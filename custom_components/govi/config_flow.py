"""Config and options flows."""

from __future__ import annotations

import socket
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, OptionsFlow
from homeassistant.const import CONF_HOST, CONF_NAME
from homeassistant.core import callback

from .const import CONF_SEGMENTS, DEFAULT_SEGMENTS, DOMAIN, MAX_SEGMENTS

SEGMENT_COUNT = vol.All(vol.Coerce(int), vol.Range(min=1, max=MAX_SEGMENTS))


class GoviConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None):
        errors: dict[str, str] = {}
        if user_input is not None:
            host = user_input[CONF_HOST].strip()
            try:
                await self.hass.async_add_executor_job(socket.gethostbyname, host)
            except OSError:
                errors[CONF_HOST] = "invalid_host"
            else:
                await self.async_set_unique_id(host)
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=user_input[CONF_NAME], data={**user_input, CONF_HOST: host}
                )
        schema = vol.Schema(
            {
                vol.Required(CONF_HOST): str,
                vol.Required(CONF_NAME, default="Bande H612A"): str,
                vol.Required(CONF_SEGMENTS, default=DEFAULT_SEGMENTS): SEGMENT_COUNT,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return GoviOptionsFlow()


class GoviOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None):
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        current = {**self.config_entry.data, **self.config_entry.options}
        schema = vol.Schema(
            {
                vol.Required(CONF_HOST, default=current[CONF_HOST]): str,
                vol.Required(CONF_SEGMENTS, default=current[CONF_SEGMENTS]): SEGMENT_COUNT,
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
