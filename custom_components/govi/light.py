"""One light for the whole strip and one per zone.

The strip cannot report zone state over the LAN, so state is assumed
and restored after a restart.
"""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components.light import (
    ATTR_BRIGHTNESS,
    ATTR_COLOR_TEMP_KELVIN,
    ATTR_RGB_COLOR,
    ColorMode,
    LightEntity,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_HOST, STATE_ON
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv, entity_platform
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity

from . import protocol
from .const import CONF_SEGMENTS, DOMAIN, MAX_SEGMENTS


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    config = {**entry.data, **entry.options}
    host, count = config[CONF_HOST], config[CONF_SEGMENTS]
    sender = Sender(hass, host)
    async_add_entities(
        [GoviStrip(entry, sender)]
        + [GoviZone(entry, sender, number) for number in range(1, count + 1)]
    )
    entity_platform.async_get_current_platform().async_register_entity_service(
        "paint",
        {
            vol.Required("segments"): vol.All(
                cv.ensure_list,
                [vol.All(vol.Coerce(int), vol.Range(min=1, max=MAX_SEGMENTS))],
            ),
            vol.Optional(ATTR_RGB_COLOR): vol.All(
                vol.Coerce(tuple), vol.ExactSequence((cv.byte,) * 3)
            ),
            vol.Optional("brightness_pct"): vol.All(
                vol.Coerce(int), vol.Range(min=0, max=100)
            ),
        },
        "async_paint",
    )


# The strip never acknowledges and drops frames that arrive too close
# together: send one frame per datagram, spaced out, and send all twice.
SEND_GAP = 0.1
SEND_PASSES = 2
BATCH_DELAY = 0.1


class Sender:
    """Serialise traffic to one strip and group simultaneous zone changes."""

    def __init__(self, hass: HomeAssistant, host: str) -> None:
        self._hass = hass
        self._host = host
        self._lock = asyncio.Lock()
        self._pending: dict = {}
        self._flush: asyncio.Task | None = None

    async def send(self, frames) -> None:
        async with self._lock:
            for _ in range(SEND_PASSES):
                for item in frames:
                    await self._hass.async_add_executor_job(
                        protocol.send, self._host, [item]
                    )
                    await asyncio.sleep(SEND_GAP)

    async def set_zone(
        self, zone: int, rgb, percent: int | None, kelvin: int | None = None
    ) -> None:
        self._pending[zone] = (rgb, percent, kelvin)
        if self._flush is None:
            self._flush = self._hass.async_create_task(self._flush_pending())
        await asyncio.shield(self._flush)

    async def _flush_pending(self) -> None:
        await asyncio.sleep(BATCH_DELAY)
        changes, self._pending, self._flush = self._pending, {}, None
        await self.send(protocol.zone_frames(changes))


class GoviLight(LightEntity, RestoreEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_assumed_state = True
    _attr_color_mode = ColorMode.RGB
    _attr_supported_color_modes = {ColorMode.RGB, ColorMode.COLOR_TEMP}
    _attr_min_color_temp_kelvin = protocol.MIN_KELVIN
    _attr_max_color_temp_kelvin = protocol.MAX_KELVIN

    def __init__(self, entry: ConfigEntry, sender: Sender) -> None:
        self._sender = sender
        self._attr_is_on = False
        self._attr_brightness = 255
        self._attr_rgb_color = (255, 255, 255)
        self._attr_color_temp_kelvin = 4000
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title,
            manufacturer="Govee",
            model="H612A",
        )

    async def async_added_to_hass(self) -> None:
        if (state := await self.async_get_last_state()) is None:
            return
        self._attr_is_on = state.state == STATE_ON
        if (value := state.attributes.get(ATTR_BRIGHTNESS)) is not None:
            self._attr_brightness = value
        if (value := state.attributes.get(ATTR_RGB_COLOR)) is not None:
            self._attr_rgb_color = tuple(value)
        if (value := state.attributes.get(ATTR_COLOR_TEMP_KELVIN)) is not None:
            self._attr_color_temp_kelvin = value
            if state.attributes.get("color_mode") == ColorMode.COLOR_TEMP:
                self._attr_color_mode = ColorMode.COLOR_TEMP

    async def _send(self, *frames: bytes) -> None:
        await self._sender.send(frames)

    def _remember(self, kwargs: dict[str, Any]) -> None:
        self._attr_brightness = kwargs.get(ATTR_BRIGHTNESS, self._attr_brightness)
        if ATTR_RGB_COLOR in kwargs:
            self._attr_rgb_color = kwargs[ATTR_RGB_COLOR]
            self._attr_color_mode = ColorMode.RGB
        if ATTR_COLOR_TEMP_KELVIN in kwargs:
            self._attr_color_temp_kelvin = kwargs[ATTR_COLOR_TEMP_KELVIN]
            self._attr_color_mode = ColorMode.COLOR_TEMP
        self._attr_is_on = True
        self.async_write_ha_state()

    @property
    def _percent(self) -> int:
        return max(1, round(self._attr_brightness * 100 / 255))

    async def async_paint(self, **kwargs: Any) -> None:
        """Paint several zones at once (service govi.paint)."""
        segments = kwargs["segments"]
        frames = [protocol.power(True)]
        if (rgb := kwargs.get(ATTR_RGB_COLOR)) is not None:
            frames.append(protocol.segment_color(segments, rgb))
        if (percent := kwargs.get("brightness_pct")) is not None:
            frames.append(protocol.segment_brightness(segments, percent))
        await self._send(*frames)


class GoviStrip(GoviLight):
    _attr_name = None

    def __init__(self, entry: ConfigEntry, sender: Sender) -> None:
        super().__init__(entry, sender)
        self._count = {**entry.data, **entry.options}[CONF_SEGMENTS]
        self._attr_unique_id = f"{entry.entry_id}_strip"

    async def async_turn_on(self, **kwargs: Any) -> None:
        frames = [protocol.power(True)]
        self._remember(kwargs)
        if ATTR_RGB_COLOR in kwargs:
            everything = range(1, self._count + 1)
            frames.append(protocol.segment_color(everything, kwargs[ATTR_RGB_COLOR]))
        if ATTR_COLOR_TEMP_KELVIN in kwargs:
            everything = range(1, self._count + 1)
            frames.append(
                protocol.segment_white(everything, kwargs[ATTR_COLOR_TEMP_KELVIN])
            )
        if ATTR_BRIGHTNESS in kwargs:
            frames.append(protocol.brightness(self._percent))
        await self._send(*frames)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self._send(protocol.power(False))
        self._attr_is_on = False
        self.async_write_ha_state()


class GoviZone(GoviLight):
    _attr_icon = "mdi:led-strip-variant"

    def __init__(self, entry: ConfigEntry, sender: Sender, number: int) -> None:
        super().__init__(entry, sender)
        self._number = number
        self._attr_name = f"Zone {number:02d}"
        self._attr_unique_id = f"{entry.entry_id}_zone_{number}"

    async def async_turn_on(self, **kwargs: Any) -> None:
        self._remember(kwargs)
        white = self._attr_color_mode == ColorMode.COLOR_TEMP
        await self._sender.set_zone(
            self._number,
            self._attr_rgb_color,
            self._percent,
            self._attr_color_temp_kelvin if white else None,
        )

    async def async_turn_off(self, **kwargs: Any) -> None:
        self._attr_is_on = False
        self.async_write_ha_state()
        # Brightness 0 leaves the zone dimly lit; black really turns it off.
        await self._sender.set_zone(self._number, (0, 0, 0), None)
