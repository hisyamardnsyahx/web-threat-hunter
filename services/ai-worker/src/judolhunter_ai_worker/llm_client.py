from __future__ import annotations

from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from .schemas import AIWorkerSettings, ChatCompletionRequest, ChatCompletionResponse

ResultModelT = TypeVar("ResultModelT", bound=BaseModel)


class LLMJsonClient:
    """JSON LLM client with Pydantic response validation."""

    def __init__(self, settings: AIWorkerSettings) -> None:
        self.settings = settings

    async def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        output_model: type[ResultModelT],
    ) -> ResultModelT | None:
        if not self.settings.can_call_llm:
            return None

        if self.settings.llm_provider == "google":
            return await self._complete_google_json(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                output_model=output_model,
            )

        return await self._complete_openai_compatible_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            output_model=output_model,
        )

    async def _complete_openai_compatible_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        output_model: type[ResultModelT],
    ) -> ResultModelT | None:

        request_body = ChatCompletionRequest(
            model=self.settings.llm_model or "",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        headers = {"Content-Type": "application/json"}
        if self.settings.llm_api_key:
            headers["Authorization"] = f"Bearer {self.settings.llm_api_key}"
        try:
            async with httpx.AsyncClient(timeout=self.settings.llm_timeout_seconds) as client:
                response = await client.post(
                    f"{self.settings.llm_api_base_url}/chat/completions",
                    headers=headers,
                    json=request_body.model_dump(mode="json"),
                )
                response.raise_for_status()
        except httpx.HTTPError:
            return None

        try:
            completion = ChatCompletionResponse.model_validate(response.json())
            content = completion.choices[0].message.content if completion.choices else None
            if not content:
                return None
            return output_model.model_validate_json(content)
        except (IndexError, ValueError, ValidationError):
            return None

    async def _complete_google_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        output_model: type[ResultModelT],
    ) -> ResultModelT | None:
        request_body = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0,
                "responseMimeType": "application/json",
            },
        }

        try:
            async with httpx.AsyncClient(timeout=self.settings.llm_timeout_seconds) as client:
                response = await client.post(
                    f"{self.settings.llm_api_base_url}/v1beta/models/{self.settings.llm_model}:generateContent",
                    headers={
                        "x-goog-api-key": self.settings.llm_api_key or "",
                        "Content-Type": "application/json",
                    },
                    json=request_body,
                )
                response.raise_for_status()
        except httpx.HTTPError:
            return None

        try:
            return output_model.model_validate_json(_google_response_text(response.json()))
        except (ValueError, ValidationError):
            return None


def _google_response_text(payload: dict) -> str:
    candidates = payload.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        return ""

    content = candidates[0].get("content") if isinstance(candidates[0], dict) else None
    parts = content.get("parts") if isinstance(content, dict) else None
    if not isinstance(parts, list):
        return ""

    return "".join(part.get("text", "") for part in parts if isinstance(part, dict))
