from typing import List, Optional
from .base import BaseProvider, ProviderError
from .youtube import YouTubeProvider

class ProviderRegistry:
    def __init__(self):
        self._providers: List[BaseProvider] = [
            YouTubeProvider(),
            # Future providers can be registered here (e.g. TwitchProvider(), SoundCloudProvider())
        ]

    def register_provider(self, provider: BaseProvider) -> None:
        self._providers.insert(0, provider)

    def get_provider(self, url: str) -> BaseProvider:
        for provider in self._providers:
            if provider.can_handle(url):
                return provider
        raise ProviderError(
            "URL não suportada no momento. Por favor, insira um link válido do YouTube (ex: https://www.youtube.com/watch?v=... ou https://youtu.be/...)",
            code="UNSUPPORTED_URL"
        )

# Global singleton
registry = ProviderRegistry()
