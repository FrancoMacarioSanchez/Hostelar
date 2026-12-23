"""La cuenta del huésped: alojamiento + consumos − pagos."""
from decimal import Decimal

from django.db.models import Sum

from .models import CashShift, Payment


def paid(booking):
    return booking.payments.filter(status="ok").aggregate(t=Sum("amount"))["t"] or Decimal(0)


def totals(booking):
    charges = sum((c.total for c in booking.charges.all()), Decimal(0))
    total, done = booking.total + charges, paid(booking)
    return {"lodging": booking.total, "charges": charges, "total": total, "paid": done, "balance": total - done}


def open_shift():
    return CashShift.objects.filter(is_open=True).first()


def expected_cash(shift):
    """Efectivo que tendría que haber: apertura + cobros en efectivo + movimientos."""
    cash = shift.payments.filter(method="cash", status="ok").aggregate(t=Sum("amount"))["t"] or Decimal(0)
    moves = shift.movements.aggregate(t=Sum("amount"))["t"] or Decimal(0)
    return shift.opening + cash + moves


def pay(booking, amount, method, who="", note="", mp_id=None, status="ok"):
    """Registra un pago (negativo = devolución). El efectivo entra en la caja abierta."""
    return Payment.objects.create(booking=booking, amount=amount, method=method, created_by=who[:120], note=note[:160], mp_id=mp_id,
                                  status=status, shift=open_shift())
