import base64
import binascii
import io

import numpy as np
from PIL import Image, UnidentifiedImageError


def image_to_base64_png(image: Image.Image) -> str:
    """
    Encode a PIL Image as a base64-encoded PNG string.
    
    This function takes a PIL Image object, saves it into an in-memory
    byte buffer in PNG format, and then encodes the byte data using base64.
    
    Args:
        image (Image.Image): The PIL Image to encode.
        
    Returns:
        str: A base64-encoded string representing the PNG image.
    """
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("utf-8")


def base64_to_image(b64_string: str) -> Image.Image:
    """
    Decode a base64 string back into a PIL Image.
    
    This function takes a base64-encoded string, decodes it into bytes,
    and attempts to open it as an image using PIL.
    
    Args:
        b64_string (str): The base64-encoded image string.
        
    Returns:
        Image.Image: The decoded PIL Image object.
        
    Raises:
        ValueError: If the input string is not a valid base64 encoded string
            or if the decoded bytes do not represent a valid image.
    """
    try:
        data = base64.b64decode(b64_string)
        return Image.open(io.BytesIO(data))
    except (binascii.Error, UnidentifiedImageError) as e:
        raise ValueError(f"Invalid base64 string or unidentifiable image: {e}")


def ndarray_to_base64(arr: np.ndarray) -> str:
    """
    Encode a numpy array into a base64 string.
    
    Saves the numpy array to an in-memory buffer using numpy's binary
    format (.npy), and then base64 encodes the resulting bytes.
    
    Args:
        arr (np.ndarray): The numpy array to encode.
        
    Returns:
        str: A base64-encoded string representing the numpy array.
    """
    buf = io.BytesIO()
    np.save(buf, arr)
    return base64.b64encode(buf.getvalue()).decode("utf-8")


def base64_to_ndarray(b64_string: str) -> np.ndarray:
    """
    Decode a base64 string back into a numpy array.
    
    Decodes the base64 string to bytes and loads the numpy array from
    the binary data.
    
    Args:
        b64_string (str): The base64-encoded numpy array string.
        
    Returns:
        np.ndarray: The decoded numpy array.
        
    Raises:
        ValueError: If the base64 string is invalid or cannot be parsed as a numpy array.
    """
    try:
        data = base64.b64decode(b64_string)
        return np.load(io.BytesIO(data))
    except (binascii.Error, ValueError, OSError) as e:
        raise ValueError(f"Invalid base64 string or numpy array data: {e}")


def resize_shorter_side(image: Image.Image, target_size: int) -> Image.Image:
    """
    Resize an image such that its shorter side matches the target size.
    
    Args:
        image (Image.Image): The original PIL Image to resize.
        target_size (int): The desired length for the shorter side of the image.
        
    Returns:
        Image.Image: A new PIL Image resized to the specified dimensions.
    """
    w, h = image.size

    # Calculate new dimensions preserving the aspect ratio
    if w < h:
        new_w = target_size
        new_h = int(h * target_size / w)
    else:
        new_h = target_size
        new_w = int(w * target_size / h)
        
    return image.resize((new_w, new_h), Image.BILINEAR)
