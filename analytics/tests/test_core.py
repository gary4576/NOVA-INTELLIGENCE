from decimal import Decimal
from analytics.core import money,validate_sale,metrics,baseline_backtest

def row():return dict(numero_documento='FAC-001',linea='1',fecha='2026-08-01',sku='NOV-ABA-001',
  cliente_codigo='CLI-0001',vendedor_codigo='VEN-01',region='Lima Metropolitana',cantidad='2',
  precio_unitario='10.50',descuento='1.00',importe_total='20.00')

def test_money_decimal():assert money('10.005')==Decimal('10.01')
def test_sale_ok():assert validate_sale(row())['importe_total']==Decimal('20.00')
def test_sale_wrong_total():
    data=row();data['importe_total']='25.00'
    try:validate_sale(data);assert False,'Debió rechazarla'
    except ValueError as e:assert 'IMPORTE_INCONSISTENTE' in str(e)
def test_metrics():
    result=metrics([10,20],[8,22]);assert result['mae']==2 and result['wape'] == 100*4/30

def test_no_leakage_baseline():
    assert baseline_backtest([1,2,3,4,5,100],4)==[2.5,3.5]
