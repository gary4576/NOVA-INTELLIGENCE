"""Regresión: un documento con 2 líneas no debe parecer duplicado de sí mismo."""
from datetime import date
from decimal import Decimal
from unittest.mock import patch
import pytest
from analytics.etl import insert_document


class FakeCursor:
    def __init__(self, existing=False):
        self.existing=existing
        self.queries=[]
        self.last_sql=''
    def execute(self, sql, params=None):
        self.last_sql=sql
        self.queries.append((sql, params))
    def fetchone(self):
        if 'FROM dw.fact_ventas WHERE numero_documento' in self.last_sql:
            return (1,) if self.existing else None
        if 'FROM dw.dim_calendario' in self.last_sql:
            return (1,)
        raise AssertionError(self.last_sql)


def sample(line):
    return dict(numero_documento='IMP-PRUEBA-2LINEAS',linea=line,fecha=date(2026,11,4),
                sku='NOV-LAC-002',producto_nombre='Yogurt Natural 1 L',categoria='Lácteos y Derivados',
                cliente_codigo='CLI-0001',cliente_nombre='Cliente 0001',cliente_tipo='MINORISTA',
                vendedor_codigo='VEN-01',vendedor_nombre='Vendedor 01',region='Costa Norte',
                cantidad=1,precio_unitario=Decimal('8.50'),descuento=Decimal('0.00'),
                importe_total=Decimal('8.50'))


def test_documento_dos_lineas_aceptadas():
    cur=FakeCursor()
    with patch('analytics.etl.dim', return_value=1):
        insert_document(cur, 999, [(2,sample(1)),(3,sample(2))])
    assert sum('FROM dw.fact_ventas WHERE numero_documento' in q[0] for q in cur.queries)==1
    assert sum('INSERT INTO dw.fact_ventas' in q[0] for q in cur.queries)==2


def test_documento_ya_existente_rechazado():
    cur=FakeCursor(existing=True)
    with pytest.raises(ValueError,match='DUPLICADO_BD'):
        insert_document(cur, 999, [(2,sample(1)),(3,sample(2))])
    assert sum('INSERT INTO dw.fact_ventas' in q[0] for q in cur.queries)==0
