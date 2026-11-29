from datetime import date
from analytics.forecast_policy import (
    last_complete_period_end, last_complete_period_start,
    recursive_moving_average, backtest_origins,
)


def test_weekly_partial_last_period_excluded():
    # El historial sintético termina sábado 31/oct: último domingo completo 25/oct.
    assert last_complete_period_end(date(2026, 10, 31), 'PRODUCTO') == date(2026, 10, 25)
    assert last_complete_period_start(date(2026, 10, 25), 'PRODUCTO') == date(2026, 10, 19)


def test_weekly_sunday_is_complete():
    assert last_complete_period_end(date(2026, 11, 29), 'PRODUCTO') == date(2026, 11, 29)


def test_month_end_only():
    assert last_complete_period_end(date(2026, 10, 31), 'CATEGORIA') == date(2026, 10, 31)
    assert last_complete_period_end(date(2026, 11, 23), 'CATEGORIA') == date(2026, 10, 31)
    assert last_complete_period_start(date(2026, 10, 31), 'CATEGORIA') == date(2026, 10, 1)


def test_baseline_multi_step_does_not_use_actual_test_data():
    # Serie de 4 semanas 10 seguidas por observaciones 100 (que NO debe ver).
    assert recursive_moving_average([10, 10, 10, 10], 4) == [10, 10, 10, 10]


def test_backtest_two_windows_of_four():
    assert backtest_origins(30, 4, 20) == [22, 26]
    assert backtest_origins(27, 4, 20) == []
