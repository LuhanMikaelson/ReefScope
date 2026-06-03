class ReefScopeError(Exception):
    """Base exception for ReefScope."""


class ModelNotLoadedError(ReefScopeError):
    """Raised when inference is attempted without a loaded model."""


class InferenceError(ReefScopeError):
    """Raised when inference fails."""


class ImageValidationError(ReefScopeError):
    """Raised when an uploaded image is invalid."""
