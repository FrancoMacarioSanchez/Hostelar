"""Cifra las credenciales de cada hotel (Mercado Pago, FacturAR) con Fernet y la clave CLAVE_CIFRADO del servidor."""
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


class NoKey(Exception):
    pass


def _fernet():
    if not settings.CLAVE_CIFRADO:
        raise NoKey("Falta CLAVE_CIFRADO en el servidor: todavía no se pueden guardar credenciales.")
    return Fernet(settings.CLAVE_CIFRADO.encode())


def encrypt(text):
    return _fernet().encrypt(text.encode()).decode() if text else ""


def decrypt(token):
    if not token or not settings.CLAVE_CIFRADO:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return ""
