"""Tarifas: precio de cada noche según temporada y día, estadía mínima y descuento por cantidad de noches."""
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import connection

CENT = Decimal("0.01")


def money(v):
    return Decimal(v).quantize(CENT, rounding=ROUND_HALF_UP)


def clean_discounts(raw):
    """[{"nights": 7, "pct": 10}] validado y ordenado. ValueError con mensaje si algo no va."""
    out = {}
    for d in raw or []:
        try:
            n, p = int(d["nights"]), int(d["pct"])
        except (KeyError, TypeError, ValueError):
            raise ValueError("Cada descuento necesita noches y porcentaje.")
        if not (2 <= n <= 365 and 1 <= p <= 90):
            raise ValueError("Los descuentos van de 2 noches en adelante y de 1 a 90 %.")
        out[n] = p
    return [{"nights": n, "pct": out[n]} for n in sorted(out)][:6]


class Pricer:
    """Carga las reglas una sola vez: sirve para cotizar muchas unidades."""

    def __init__(self, rules=None, discounts=None):
        from tenants.models import Hotel

        from .models import RateRule
        self.rules = list(RateRule.objects.filter(is_active=True)) if rules is None else rules  # ya vienen por prioridad
        if discounts is None:
            discounts = Hotel.objects.filter(schema_name=connection.schema_name).values_list("stay_discounts", flat=True).first()
        self.discounts = discounts or []

    def rule_for(self, room, day, use):
        """La de mayor prioridad que define lo pedido: una regla de solo estadía mínima no borra el precio de temporada."""
        for r in self.rules:
            if (use(r) and r.room_id in (None, room.pk) and (not r.start or day >= r.start) and (not r.end or day <= r.end)
                    and (not r.weekdays or day.weekday() in r.weekdays)):
                return r
        return None

    def quote(self, room, bed, check_in, check_out):
        base = Decimal(bed.effective_price if bed else room.price)
        n = max((check_out - check_in).days, 1)
        nightly = []
        for i in range(n):
            day = check_in + timedelta(days=i)
            r = self.rule_for(room, day, lambda x: x.price is not None or x.adjust_pct is not None)
            price = base
            if r and r.price is not None:
                price = Decimal(r.price)
            elif r and r.adjust_pct is not None:
                price = base * (100 + r.adjust_pct) / 100
            nightly.append({"date": day.isoformat(), "price": str(money(price)), "rule": r.name if r else ""})
        subtotal = sum(Decimal(x["price"]) for x in nightly)
        pct = max([int(d["pct"]) for d in self.discounts if n >= int(d["nights"])], default=0)
        total = money(subtotal * (100 - pct) / 100)
        first = self.rule_for(room, check_in, lambda x: x.min_nights)
        return {"price_per_night": str(money(total / n)), "total": str(total), "subtotal": str(money(subtotal)), "discount_pct": pct,
                "min_nights": first.min_nights if first else 1, "nightly": nightly}


def quote(room, bed, check_in, check_out):
    return Pricer().quote(room, bed, check_in, check_out)
