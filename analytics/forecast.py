"""Predicción de demanda con series homogéneas y backtesting temporal multi-paso.

La fuente predeterminada es SIMULADO para la demostración académica.
No mezcla unas pocas ventas IMPORTADO con una historia sintética completa.
Usa solo períodos completos hasta el último día cubierto por la fuente.
"""
from collections import defaultdict
from datetime import date, timedelta
import json
import math
import os

import numpy as np
from sklearn.ensemble import RandomForestRegressor

from .core import metrics
from .etl import dbconnect
from .forecast_policy import (
    last_complete_period_end,
    last_complete_period_start,
    recursive_moving_average,
    backtest_origins,
)


def features(periods):
    return np.asarray([
        [i,
         math.sin(2 * math.pi * p.isocalendar().week / 52.18),
         math.cos(2 * math.pi * p.isocalendar().week / 52.18),
         math.sin(2 * math.pi * p.month / 12),
         math.cos(2 * math.pi * p.month / 12)]
        for i, p in enumerate(periods)
    ], dtype=float)


def next_period(p, level):
    if level == 'PRODUCTO':
        return p + timedelta(days=7)
    return date(p.year + 1, 1, 1) if p.month == 12 else date(p.year, p.month + 1, 1)


def make_series(rows, level, last_period=None):
    """Rellena ceros DENTRO de la cobertura conocida, no después de ella."""
    by = defaultdict(dict)
    names = {}
    for period, pk, name, value in rows:
        by[pk][period] = float(value)
        names[pk] = name
    if not by:
        raise ValueError('No hay ventas del origen seleccionado en períodos completos')
    start = min(min(series) for series in by.values())
    end = last_period if last_period is not None else max(max(series) for series in by.values())
    if end < start:
        raise ValueError('No hay períodos completos suficientes')
    periods = []
    current = start
    while current <= end:
        periods.append(current)
        current = next_period(current, level)
    return {
        pk: (names[pk], periods, [by[pk].get(period, 0.0) for period in periods])
        for pk in by
    }


def _get_data(cur, level, source, cutoff):
    """Para pronósticos no se mezclan datos SIMULADO e IMPORTADO."""
    if level == 'PRODUCTO':
        cur.execute('''
            WITH top_productos AS (
                SELECT f.id_producto
                FROM dw.fact_ventas f
                JOIN dw.dim_producto p ON p.id_producto = f.id_producto
                JOIN dw.dim_calendario c ON c.id_fecha = f.id_fecha
                WHERE f.origen_dato = %s AND c.fecha <= %s AND p.estado = 'ACTIVO'
                GROUP BY f.id_producto
                ORDER BY SUM(f.importe_total) DESC
                LIMIT 10
            )
            SELECT c.inicio_semana, p.id_producto, p.nombre, SUM(f.cantidad) AS unidades
            FROM dw.fact_ventas f
            JOIN dw.dim_calendario c ON c.id_fecha = f.id_fecha
            JOIN dw.dim_producto p ON p.id_producto = f.id_producto
            JOIN top_productos t ON t.id_producto = p.id_producto
            WHERE f.origen_dato = %s AND c.fecha <= %s
            GROUP BY c.inicio_semana, p.id_producto, p.nombre
            ORDER BY c.inicio_semana
        ''', (source, cutoff, source, cutoff))
    else:
        cur.execute('''
            SELECT c.inicio_mes, k.id_categoria, k.nombre, SUM(f.cantidad) AS unidades
            FROM dw.fact_ventas f
            JOIN dw.dim_calendario c ON c.id_fecha = f.id_fecha
            JOIN dw.dim_producto p ON p.id_producto = f.id_producto
            JOIN dw.dim_categoria k ON k.id_categoria = p.id_categoria
            WHERE f.origen_dato = %s AND c.fecha <= %s
            GROUP BY c.inicio_mes, k.id_categoria, k.nombre
            ORDER BY c.inicio_mes
        ''', (source, cutoff))
    return cur.fetchall()


def _evaluate_rolling(periods, values, horizon, minimum_training):
    """Dos ventanas temporales: ambos modelos predicen 4/3 períodos sin ver sus reales."""
    origins = backtest_origins(len(values), horizon, minimum_training)
    if not origins:
        return None
    all_features = features(periods)
    actual = []
    base_pred = []
    rf_pred = []
    for origin in origins:
        model = RandomForestRegressor(
            n_estimators=90, min_samples_leaf=3, random_state=42, n_jobs=1
        )
        model.fit(all_features[:origin], np.asarray(values[:origin], dtype=float))
        end = origin + horizon
        actual.extend(values[origin:end])
        base_pred.extend(recursive_moving_average(values[:origin], horizon))
        rf_pred.extend(np.maximum(model.predict(all_features[origin:end]), 0.0).tolist())
    return actual, base_pred, rf_pred, periods[origins[0]:]


def compute_forecast(level='PRODUCTO'):
    if level not in ('PRODUCTO', 'CATEGORIA'):
        raise ValueError('Nivel inválido')
    source = os.environ.get('NOVA_FORECAST_SOURCE', 'SIMULADO').strip().upper()
    if source not in ('SIMULADO', 'IMPORTADO'):
        raise ValueError('NOVA_FORECAST_SOURCE debe ser SIMULADO o IMPORTADO')
    granularity = 'SEMANAL' if level == 'PRODUCTO' else 'MENSUAL'
    horizon = 4 if level == 'PRODUCTO' else 3
    min_train = 20 if level == 'PRODUCTO' else 16
    conn = dbconnect()
    run_id = None
    try:
        with conn.cursor() as cur:
            cur.execute('''SELECT MAX(c.fecha)
                FROM dw.fact_ventas f
                JOIN dw.dim_calendario c ON c.id_fecha=f.id_fecha
                WHERE f.origen_dato=%s''', (source,))
            last_source_date = cur.fetchone()[0]
            if last_source_date is None:
                raise ValueError(f'No hay ventas de origen {source} para pronosticar')
            cutoff = last_complete_period_end(last_source_date, level)
            last_period = last_complete_period_start(cutoff, level)
            rows = _get_data(cur, level, source, cutoff)
        series = make_series(rows, level, last_period)
        metadata = json.dumps({
            'baseline': 'PROMEDIO_4',
            'alternativa': 'RANDOM_FOREST',
            'fuente': source,
            'ultima_fecha_fuente': last_source_date.isoformat(),
            'fecha_corte': cutoff.isoformat(),
            'periodos': 'SOLO_COMPLETOS',
            'backtesting': 'DOS_ORIGENES_CRONOLOGICOS_MULTIPASO',
            'ventanas': 2,
            'horizonte_por_ventana': horizon,
        }, ensure_ascii=False)
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute('''INSERT INTO analytics.corridas_modelo
                    (nivel,granularidad,horizonte,fecha_corte,parametros)
                    VALUES (%s,%s,%s,%s,%s::jsonb) RETURNING id_corrida''',
                    (level, granularity, horizon, cutoff, metadata))
                run_id = cur.fetchone()[0]
        processed = 0
        for pk, (name, periods, values) in series.items():
            evaluated = _evaluate_rolling(periods, values, horizon, min_train)
            if evaluated is None:
                continue
            actual, baseline, model_pred, _ = evaluated
            base_score = metrics(actual, baseline)
            rf_score = metrics(actual, model_pred)
            base_error = base_score['wape'] if base_score['wape'] is not None else base_score['mae']
            rf_error = rf_score['wape'] if rf_score['wape'] is not None else rf_score['mae']
            winner = 'RANDOM_FOREST' if rf_error < base_error else 'PROMEDIO_4'
            future = []
            current = periods[-1]
            for _ in range(horizon):
                current = next_period(current, level)
                future.append(current)
            if winner == 'RANDOM_FOREST':
                final_model = RandomForestRegressor(
                    n_estimators=90, min_samples_leaf=3, random_state=42, n_jobs=1
                )
                final_model.fit(features(periods), np.asarray(values, dtype=float))
                prediction = np.maximum(
                    final_model.predict(features(periods + future)[-horizon:]), 0.0
                ).tolist()
            else:
                prediction = recursive_moving_average(values, horizon)
            with conn.transaction():
                with conn.cursor() as cur:
                    key = 'id_producto' if level == 'PRODUCTO' else 'id_categoria'
                    for model_name, score in [('PROMEDIO_4', base_score), ('RANDOM_FOREST', rf_score)]:
                        cur.execute(f'''INSERT INTO analytics.metricas_modelo
                            (id_corrida,{key},modelo,es_linea_base,n_prueba,mae,rmse,wape,mape,
                             n_excluidos_mape,supera_linea_base)
                            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
                            (run_id, pk, model_name, model_name == 'PROMEDIO_4',
                             score['n_prueba'], score['mae'], score['rmse'], score['wape'],
                             score['mape'], score['n_excluidos_mape'],
                             model_name == 'RANDOM_FOREST' and rf_error < base_error))
                    tested = model_pred if winner == 'RANDOM_FOREST' else baseline
                    origin = len(periods) - len(actual)
                    for p, a, predicted in zip(periods[origin:], actual, tested):
                        cur.execute(f'''INSERT INTO analytics.predicciones
                            (id_corrida,{key},modelo,tipo,periodo,valor_real,valor_predicho)
                            VALUES (%s,%s,%s,'PRUEBA',%s,%s,%s)''',
                            (run_id, pk, winner, p, float(a), float(round(predicted, 2))))
                    for p, predicted in zip(future, prediction):
                        cur.execute(f'''INSERT INTO analytics.predicciones
                            (id_corrida,{key},modelo,tipo,periodo,valor_predicho)
                            VALUES (%s,%s,%s,'FUTURO',%s,%s)''',
                            (run_id, pk, winner, p, float(round(predicted, 2))))
            processed += 1
        if processed == 0:
            raise ValueError('Datos insuficientes para una evaluación temporal confiable')
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("UPDATE analytics.corridas_modelo SET estado='COMPLETADA',finalizado_en=now() WHERE id_corrida=%s", (run_id,))
        return {'id_corrida': run_id, 'series_procesadas': processed,
                'nivel': level, 'horizonte': horizon, 'fuente': source,
                'fecha_corte': cutoff.isoformat()}
    except Exception as exc:
        if run_id:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute("UPDATE analytics.corridas_modelo SET estado='FALLIDA',finalizado_en=now(),mensaje_error=%s WHERE id_corrida=%s", (str(exc)[:1000], run_id))
        raise
    finally:
        conn.close()
