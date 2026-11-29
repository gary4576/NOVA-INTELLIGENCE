"""ETL local de CSV al almacén dimensional de NOVA.

Admite errores parciales, pero un documento completo se acepta/rechaza como unidad.
Documentos previamente existentes nunca se modifican ni se duplican.
"""
import csv
from collections import defaultdict
from pathlib import Path
import os
import psycopg
from .core import validate_sale

COLS=['numero_documento','linea','fecha','sku','producto_nombre','categoria','cliente_codigo','cliente_nombre','cliente_tipo','vendedor_codigo','vendedor_nombre','region','cantidad','precio_unitario','descuento','importe_total']


def dbconnect():
    return psycopg.connect(host=os.environ.get('PGHOST','127.0.0.1'),port=int(os.environ.get('PGPORT','5432')),
       dbname=os.environ.get('PGDATABASE','nova_intelligence'),user='nova_etl',
       password=os.environ['NOVA_ETL_PASSWORD'],connect_timeout=10,autocommit=True)


def log_error(cursor,job,line,field,code,message,original=''):
    cursor.execute('''INSERT INTO etl.errores_importacion (id_importacion,fila_numero,campo,codigo_error,mensaje,valor_original)
        VALUES (%s,%s,%s,%s,%s,%s)''',(job,line,field,code,message[:2000],str(original)[:1000]))


def dim(cursor,table,key,value,columns=None):
    """Resuelve dimensión única por código/nombre mediante sentencias parametrizadas."""
    allowed={'dw.dim_region','dw.dim_categoria','dw.dim_cliente','dw.dim_vendedor','dw.dim_producto'}
    if table not in allowed or key not in ['nombre','codigo','sku']:raise ValueError('Dimensión inválida')
    idcol={'dw.dim_region':'id_region','dw.dim_categoria':'id_categoria','dw.dim_cliente':'id_cliente',
          'dw.dim_vendedor':'id_vendedor','dw.dim_producto':'id_producto'}[table]
    cursor.execute(f'SELECT {idcol} FROM {table} WHERE {key}=%s',(value,))
    row=cursor.fetchone()
    if row:return row[0]
    cols={key:value,**(columns or {})}
    fields=','.join(cols);placeholders=','.join(['%s']*len(cols))
    cursor.execute(f'INSERT INTO {table} ({fields}) VALUES ({placeholders}) ON CONFLICT ({key}) DO NOTHING RETURNING {idcol}',tuple(cols.values()))
    created=cursor.fetchone()
    if created:return created[0]
    cursor.execute(f'SELECT {idcol} FROM {table} WHERE {key}=%s',(value,))
    return cursor.fetchone()[0]


def insert_document(cur,job,records):
    """Inserta un documento completo de forma atómica (transacción externa)."""
    if not records:
        return
    documento = records[0][1]['numero_documento']
    if any(row['numero_documento'] != documento for _num, row in records):
        raise ValueError('FORMATO_INVALIDO: documentos mezclados')

    # Comprobar UNA sola vez antes de insertar la primera línea.
    # Si se comprueba dentro del for, la segunda línea se rechaza a sí misma.
    cur.execute('SELECT 1 FROM dw.fact_ventas WHERE numero_documento=%s LIMIT 1', (documento,))
    if cur.fetchone():
        raise ValueError('DUPLICADO_BD: documento existente')

    for rownum,row in records:
        cur.execute('SELECT 1 FROM dw.dim_calendario WHERE fecha=%s',(row['fecha'],))
        if not cur.fetchone():raise ValueError('FECHA_INVALIDA: fecha fuera del calendario')
        category=(row.get('categoria') or 'Sin categoría').strip()
        category_id=dim(cur,'dw.dim_categoria','nombre',category)
        unit=row['precio_unitario']
        product_id=dim(cur,'dw.dim_producto','sku',row['sku'].strip(),{'nombre':(row.get('producto_nombre') or row['sku']).strip(),'id_categoria':category_id,'precio_lista':unit})
        customer_id=dim(cur,'dw.dim_cliente','codigo',row['cliente_codigo'].strip(),{'nombre':(row.get('cliente_nombre') or row['cliente_codigo']).strip(),'tipo':row['cliente_tipo']})
        salesperson_id=dim(cur,'dw.dim_vendedor','codigo',row['vendedor_codigo'].strip(),{'nombre':(row.get('vendedor_nombre') or row['vendedor_codigo']).strip()})
        region_id=dim(cur,'dw.dim_region','nombre',row['region'].strip())
        cur.execute('''INSERT INTO etl.stg_ventas (id_importacion,fila_numero,numero_documento,linea,fecha,sku,producto_nombre,categoria,cliente_codigo,cliente_nombre,cliente_tipo,vendedor_codigo,vendedor_nombre,region,cantidad,precio_unitario,descuento,importe_total)
          VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
          (job,rownum,row['numero_documento'],row['linea'],row['fecha'],row['sku'],row.get('producto_nombre'),category,row['cliente_codigo'],row.get('cliente_nombre'),row['cliente_tipo'],row['vendedor_codigo'],row.get('vendedor_nombre'),row['region'],row['cantidad'],unit,row['descuento'],row['importe_total']))
        cur.execute('''INSERT INTO dw.fact_ventas(numero_documento,linea,id_fecha,id_producto,id_cliente,id_vendedor,id_region,cantidad,precio_unitario,descuento,importe_total,id_importacion,origen_dato)
           VALUES(%s,%s,to_char(%s::date,'YYYYMMDD')::int,%s,%s,%s,%s,%s,%s,%s,%s,%s,'IMPORTADO')''',
           (row['numero_documento'],row['linea'],row['fecha'],product_id,customer_id,salesperson_id,region_id,row['cantidad'],unit,row['descuento'],row['importe_total'],job))


def import_file(job:int,file_path:Path):
    """El servicio FastAPI valida que file_path sea un archivo dentro de uploads/."""
    conn=dbconnect();accepted=rejected=processed=0
    try:
        with file_path.open('r',encoding='utf-8-sig',newline='') as file:
            reader=csv.DictReader(file)
            if not reader.fieldnames or not set(COLS).issubset(set(reader.fieldnames)):
                raise ValueError('FORMATO_INVALIDO: encabezados CSV faltantes: '+', '.join(sorted(set(COLS)-set(reader.fieldnames or []))))
            grouped=defaultdict(list);parse_errors=[]
            for rownum,raw in enumerate(reader,start=2):
                processed+=1
                if processed>40000:raise ValueError('Máximo 40 000 filas por archivo')
                try:
                    if None in raw:raise ValueError('FORMATO_INVALIDO: columnas adicionales')
                    doc=str(raw.get('numero_documento') or '').strip()
                    grouped[doc].append((rownum,validate_sale(raw),None))
                except ValueError as exc:
                    doc=str(raw.get('numero_documento') or '').strip()
                    grouped[doc].append((rownum,None,str(exc)))
        with conn.cursor() as cur:
            for document,items in grouped.items():
                errors=[(n,e) for n,_r,e in items if e]
                valid=[(n,r) for n,r,e in items if r is not None]
                if not errors and valid:
                    attrs=[(r['fecha'],r['cliente_codigo'],r['vendedor_codigo'],r['region']) for _n,r in valid]
                    if len(set(attrs))!=1:errors=[(valid[0][0],'FORMATO_INVALIDO: datos de cabecera contradictorios en un mismo documento')]
                    elif sorted(r['linea'] for _n,r in valid)!=list(range(1,len(valid)+1)):
                        errors=[(valid[0][0],'FORMATO_INVALIDO: líneas deben ser 1..N sin duplicados')]
                if not errors:
                    try:
                        with conn.transaction():insert_document(cur,job,valid)
                        accepted+=len(valid)
                    except Exception as exc:
                        # No duplicar el prefijo: "DUPLICADO_BD: DUPLICADO_BD: ..."
                        mensaje = str(exc)
                        codigo = 'DUPLICADO_BD' if 'DUPLICADO_BD' in mensaje else 'OTRO'
                        if not mensaje.startswith(codigo + ':'):
                            mensaje = codigo + ': ' + mensaje
                        errors=[(items[0][0], mensaje)]
                if errors:
                    rejected+=len(items)
                    with conn.transaction():
                        for line,message in errors:
                            code=message.split(':',1)[0]
                            if code not in ('CAMPO_NULO','FECHA_INVALIDA','CANTIDAD_INVALIDA','PRECIO_INVALIDO','DESCUENTO_INVALIDO','IMPORTE_INCONSISTENTE','DUPLICADO_ARCHIVO','DUPLICADO_BD','FORMATO_INVALIDO','OTRO'):code='OTRO'
                            log_error(cur,job,line,None,code,message,document)
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute('''UPDATE etl.historial_importaciones SET total_procesados=%s,total_aceptados=%s,total_rechazados=%s,estado='COMPLETADA',finalizado_en=now() WHERE id_importacion=%s''',(processed,accepted,rejected,job))
                cur.execute('DELETE FROM etl.stg_ventas WHERE id_importacion=%s',(job,))
        return {'procesados':processed,'aceptados':accepted,'rechazados':rejected}
    except Exception as exc:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute('''UPDATE etl.historial_importaciones SET estado='FALLIDA',total_procesados=%s,total_aceptados=%s,total_rechazados=%s,mensaje_error=%s,finalizado_en=now() WHERE id_importacion=%s''',(processed,accepted,rejected,str(exc)[:1000],job))
        raise
    finally:conn.close()
