"""Servicio Python interno. Ejecutar SOLO en 127.0.0.1.

FastAPI permite separar el procesamiento analítico de la API pública Node.
"""
from pathlib import Path
import os
import secrets
from dotenv import load_dotenv
from fastapi import FastAPI,Header,HTTPException,Depends
from pydantic import BaseModel,Field
from .etl import import_file
from .forecast import compute_forecast

ROOT=Path(__file__).resolve().parent.parent
load_dotenv(ROOT/'.env')
app=FastAPI(title='NOVA Internal Analytics',docs_url=None,redoc_url=None,openapi_url=None)

def authorize(x_nova_service_key:str=Header(default='')):
    secret=os.environ.get('NOVA_SERVICE_KEY','')
    if len(secret)<32 or not secrets.compare_digest(secret,x_nova_service_key):
        raise HTTPException(status_code=403,detail='Acceso interno no autorizado')

class ImportRequest(BaseModel):
    id_importacion:int=Field(gt=0)
    filename:str=Field(pattern=r'^[a-zA-Z0-9_-]+\.csv$')
class ForecastRequest(BaseModel):
    nivel:str=Field(pattern=r'^(PRODUCTO|CATEGORIA)$')

@app.get('/health')
def health():return {'status':'ok','service':'nova-analytics'}

@app.post('/internal/import',dependencies=[Depends(authorize)])
def import_csv(body:ImportRequest):
    target=(ROOT/'uploads'/body.filename).resolve()
    if target.parent!=(ROOT/'uploads').resolve() or not target.is_file():raise HTTPException(status_code=400,detail='Archivo inexistente o inseguro')
    try:return import_file(body.id_importacion,target)
    except Exception as exc:raise HTTPException(status_code=422,detail=str(exc)[:600]) from exc

@app.post('/internal/forecast',dependencies=[Depends(authorize)])
def forecast(body:ForecastRequest):
    try:return compute_forecast(body.nivel)
    except Exception as exc:raise HTTPException(status_code=422,detail=str(exc)[:600]) from exc
