"""Reglas puras para pronósticos: cortes de períodos y backtesting sin fuga temporal."""
from calendar import monthrange
from datetime import date, timedelta


def last_complete_period_end(last_observed_date: date, level: str) -> date:
    """Devuelve el último domingo/fin de mes cuyo período está COMPLETO.

    No considera que una semana/mes con ventas aisladas sea un período completo:
    la cobertura de la fuente debe verificarse por separado.
    """
    if level == "PRODUCTO":  # semanas lunes a domingo
        return last_observed_date - timedelta(days=(last_observed_date.weekday() + 1) % 7)
    if level == "CATEGORIA":
        last_day = date(last_observed_date.year, last_observed_date.month,
                        monthrange(last_observed_date.year, last_observed_date.month)[1])
        return last_observed_date if last_observed_date == last_day else last_observed_date.replace(day=1) - timedelta(days=1)
    raise ValueError("Nivel de pronóstico inválido")


def last_complete_period_start(end: date, level: str) -> date:
    if level == "PRODUCTO":
        return end - timedelta(days=6)
    if level == "CATEGORIA":
        return end.replace(day=1)
    raise ValueError("Nivel de pronóstico inválido")


def recursive_moving_average(history, horizon: int, window: int = 4) -> list[float]:
    """Pronóstico multi-paso: no utiliza valores reales del período de evaluación."""
    if not history or horizon < 1 or window < 1:
        raise ValueError("Historial, horizonte y ventana deben ser positivos")
    observed = [float(v) for v in history]
    predicted = []
    for _ in range(horizon):
        value = max(0.0, sum(observed[-window:]) / min(window, len(observed)))
        predicted.append(value)
        observed.append(value)
    return predicted


def backtest_origins(count: int, horizon: int, minimum_training: int) -> list[int]:
    """Dos cortes temporales; cada uno evalúa exactamente `horizon` períodos futuros."""
    if count < minimum_training + 2 * horizon:
        return []
    return [count - 2 * horizon, count - horizon]
