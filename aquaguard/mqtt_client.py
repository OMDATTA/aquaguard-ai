"""Small MQTT subscriber bridge used by the Streamlit dashboard."""
from __future__ import annotations

import json
import queue
import threading
import uuid
from typing import Any


class MQTTSubscriber:
    def __init__(self, host: str, port: int, topic: str, username: str = "", password: str = ""):
        try:
            import paho.mqtt.client as mqtt
        except ImportError as exc:
            raise RuntimeError("MQTT support requires paho-mqtt. Install requirements.txt.") from exc

        self.host = host
        self.port = int(port)
        self.topic = topic
        self.messages: queue.Queue[dict[str, Any]] = queue.Queue(maxsize=500)
        self.connected = threading.Event()
        self.last_error = ""
        client_id = f"aquaguard-dashboard-{uuid.uuid4().hex[:10]}"
        self.client = mqtt.Client(
            callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
            client_id=client_id,
            clean_session=True,
        )
        if username:
            self.client.username_pw_set(username, password or None)
        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        if getattr(reason_code, "is_failure", False):
            self.last_error = f"MQTT connection refused: {reason_code}"
            return
        self.connected.set()
        client.subscribe(self.topic, qos=0)

    def _on_disconnect(self, client, userdata, disconnect_flags, reason_code, properties):
        self.connected.clear()
        if str(reason_code) not in {"Success", "0"}:
            self.last_error = f"Disconnected: {reason_code}"

    def _on_message(self, client, userdata, message):
        try:
            payload = json.loads(message.payload.decode("utf-8"))
            if not isinstance(payload, dict):
                return
            payload["mqtt_topic"] = message.topic
            try:
                self.messages.put_nowait(payload)
            except queue.Full:
                try:
                    self.messages.get_nowait()
                    self.messages.put_nowait(payload)
                except queue.Empty:
                    pass
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.last_error = f"Invalid JSON telemetry: {exc}"

    def start(self):
        self.client.connect(self.host, self.port, keepalive=60)
        self.client.loop_start()
        return self

    def drain(self, max_items: int = 100) -> list[dict[str, Any]]:
        items = []
        for _ in range(max_items):
            try:
                items.append(self.messages.get_nowait())
            except queue.Empty:
                break
        return items

    def stop(self):
        try:
            self.client.loop_stop()
            self.client.disconnect()
        finally:
            self.connected.clear()
