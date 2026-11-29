"""Cálculos puros del ETL y predicción: diseñados para pruebas unitarias."""
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import math

CENT = Decimal('0.01')

def money(value):
    try:
        d = Decimal(str(value).strip()).quantize(CENT, rounding=ROUND_HALF_UP)
        if not d.is_finite():
            raise ValueError('Número no finito')
        return d
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError('Importe monetario inválido') from exc

def validate_sale(row):
    required=['numero_documento','linea','fecha','sku','cliente_codigo','vendedor_codigo','region','cantidad','precio_unitario','descuento','importe_total']
    for key in required:
        if not str(row.get(key,'')).strip():
            raise ValueError(f'CAMPO_NULO: {key}')
    documento=str(row['numero_documento']).strip()
    if len(documento)>30 or documento.startswith('SIM-') or documento.startswith('TEST-'):
        raise ValueError('FORMATO_INVALIDO: documento reservado o demasiado largo')
    try:
        line=int(row['linea']);amount=int(row['cantidad']);when=date.fromisoformat(row['fecha'])
    except (TypeError, ValueError) as exc:
        raise ValueError('FORMATO_INVALIDO: linea, cantidad o fecha') from exc
    if line<1 or line>32767 or amount<=0:
        raise ValueError('CANTIDAD_INVALIDA: linea/cantidad debe ser positiva')
    if not date(2023,1,1)<=when<=date(2027,12,31):
        raise ValueError('FECHA_INVALIDA: fuera del calendario 2023-2027')
    unit=money(row['precio_unitario']);discount=money(row['descuento']);reported=money(row['importe_total']);expected=(unit*amount-discount).quantize(CENT)
    if unit<0:raise ValueError('PRECIO_INVALIDO')
    if discount<0 or discount>unit*amount:raise ValueError('DESCUENTO_INVALIDO')
    if reported!=expected:raise ValueError(f'IMPORTE_INCONSISTENTE: esperado {expected}')
    for key,maxlen in [('sku',30),('cliente_codigo',30),('vendedor_codigo',30),('region',80),('producto_nombre',150),('categoria',80),('cliente_nombre',150),('vendedor_nombre',150)]:
        if len(str(row.get(key,'')).strip())>maxlen:raise ValueError(f'FORMATO_INVALIDO: {key} demasiado largo')
    tipo=(row.get('cliente_tipo') or 'MINORISTA').strip().upper()
    if tipo not in ('MINORISTA','MAYORISTA','CORPORATIVO'):raise ValueError('FORMATO_INVALIDO: cliente_tipo')
    return {**row,'numero_documento':documento,'linea':line,'cantidad':amount,'fecha':when,
            'precio_unitario':unit,'descuento':discount,'importe_total':reported,'cliente_tipo':tipo}

def metrics(actual,predicted):
    if len(actual)!=len(predicted) or not actual:raise ValueError('Serie vacía o desigual')
    errors=[abs(float(a)-float(p)) for a,p in zip(actual,predicted)]
    mae=sum(errors)/len(errors)
    rmse=math.sqrt(sum(e*e for e in errors)/len(errors))
    denom=sum(abs(float(x)) for x in actual)
    wape=100*sum(errors)/denom if denom>0 else None
    pairs=[(float(a),e) for a,e in zip(actual,errors) if abs(float(a))>0.01]
    mape=100*sum(e/abs(a) for a,e in pairs)/len(pairs) if pairs else None
    return dict(mae=mae,rmse=rmse,wape=wape,mape=mape,n_excluidos_mape=len(errors)-len(pairs),n_prueba=len(errors))

def baseline_backtest(history,split):
    output=[]
    for index in range(split,len(history)):
        window=history[max(0,index-4):index]
        output.append(sum(window)/len(window) if window else 0.)
    return output
