'use strict';
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN',maximumFractionDigits:2}).format(Number(n)||0);
const number=n=>new Intl.NumberFormat('es-PE').format(Number(n)||0);
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayDate=()=>new Date().toISOString().slice(0,10);
const colors=['#625ef4','#26a9d9','#17b99d','#ffb15f','#ed7895','#8c9bb9','#a474dd','#55bbb0'];
const state={user:null,view:'dashboard',charts:{},ventasPage:1,ventasTotal:0,ventasQuery:{},forecast:null,inteligenciaData:null};
const csrf=()=>decodeURIComponent((document.cookie.split('; ').find(s=>s.startsWith('nova_csrf='))||'').split('=').slice(1).join('='));
async function api(url,options={}){
 const init={credentials:'same-origin',...options,headers:{...options.headers}};
 if(options.body instanceof FormData){}else if(options.body!==undefined){init.headers['Content-Type']='application/json';init.body=JSON.stringify(options.body);}
 if(!['GET','HEAD'].includes((init.method||'GET').toUpperCase()))init.headers['X-CSRF-Token']=csrf();
 const response=await fetch(url,init);const result=await response.json().catch(()=>({}));
 if(!response.ok){if(response.status===401 && !url.includes('/auth/login'))showLogin();throw new Error(result.error||`Error HTTP ${response.status}`);}
 return result;
}
function toast(message,isError=false){const node=$('toast');node.textContent=message;node.className='toast'+(isError?' error':'');clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.classList.add('hidden'),5000);}
function showLogin(){if($('registerForm')){$('registerForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('showRegister').classList.toggle('hidden',!window.novaRegistrationEnabled);$('authIntro').classList.remove('hidden');$('registrationInfo').classList.toggle('hidden',!window.novaRegistrationEnabled);$('registerForm').classList.add('hidden');document.querySelector('.login-help').classList.remove('hidden');}$('workspace').classList.add('hidden');$('loginScreen').classList.remove('hidden');state.user=null;}
function showApp(user){state.user=user;$('workspace').classList.remove('hidden');$('loginScreen').classList.add('hidden');$('userName').textContent=user.nombre;$('userRole').textContent=user.rol==='admin'?'Administrador':'Analista';$('userAvatar').textContent=(user.nombre||'N')[0].toUpperCase();$('adminNav').classList.toggle('hidden',user.rol!=='admin');$('etlNav').classList.toggle('hidden',user.rol!=='admin');
 for(const id of ['uploadBtn','forecastBtn']){$(id).disabled=user.rol!=='admin';$(id).title=user.rol!=='admin'?'Disponible para administradores':'';}
 switchView('dashboard');initFilters().catch(e=>toast(e.message,true));}
function switchView(view){if(['usuarios','importaciones'].includes(view)&&state.user?.rol!=='admin')return;
 state.view=view;document.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-'+view));
 document.querySelectorAll('.nav-link').forEach(el=>el.classList.toggle('active',el.dataset.view===view));
 $('breadcrumbTitle').textContent={dashboard:'Dashboard',ventas:'Ventas',productos:'Productos',importaciones:'Importación ETL',predicciones:'Predicción de demanda',pareto:'Pareto ABC',anomalias:'Anomalías',inteligencia:'Inteligencia Comercial',powerbi:'Power BI',usuarios:'Usuarios'}[view]||view;
 $('sidebar').classList.remove('shown');
 const handlers={dashboard:loadDashboard,ventas:loadVentas,productos:loadProductos,importaciones:loadImports,predicciones:loadForecast,pareto:loadPareto,anomalias:loadAnomalias,inteligencia:loadInteligencia,powerbi:loadPowerBI,usuarios:loadUsers};
 Promise.resolve(handlers[view]?.()).catch(err=>toast(err.message,true));
}
function buildChart(key,id,type,data,options={}){if(typeof Chart==='undefined'){toast('No se pudo cargar Chart.js. Ejecuta npm install en la carpeta server.',true);return;}
 state.charts[key]?.destroy();state.charts[key]=new Chart($(id),{type,data,options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:type==='doughnut',position:'bottom',labels:{boxWidth:9,usePointStyle:true,font:{size:10},padding:15}},tooltip:{callbacks:{label:c=>`${c.dataset.label||c.label}: ${money(c.raw)}`}}},scales:type==='doughnut'?{}:{x:{grid:{display:false},ticks:{font:{size:10},color:'#9399ac'}},y:{grid:{color:'#f1f2f8'},ticks:{font:{size:10},color:'#9399ac',callback:v=>Number(v).toLocaleString('es-PE')}}},...options}});
}
async function initFilters(){const d=await api('/api/dashboard/filters');
 for(const [id,items,key] of [['filterCategory',d.categorias,'id_categoria'],['filterRegion',d.regiones,'id_region']]){
 $(id).innerHTML='<option value="">Todas</option>'+items.map(x=>`<option value="${x[key]}">${escapeHtml(x.nombre)}</option>`).join('');}
}
function filters(){const fd=new FormData($('dashboardFilters'));const params=new URLSearchParams();for(const [k,v] of fd.entries())if(v)params.set(k,v);return params;}
async function loadDashboard(){
 const qs=filters();
 const d=await api('/api/dashboard/overview'+(qs.size?'?'+qs:''));
 $('kpiSales').textContent=money(d.kpis.ventas);
 $('kpiTransactions').textContent=number(d.kpis.transacciones);
 $('kpiUnits').textContent=number(d.kpis.unidades);
 $('kpiTicket').textContent=money(d.kpis.ticket);
 const info=d.meta?.cobertura||{};
 const fuente=d.meta?.origen||'SIMULADO';
 $('dashboardSourceTag').textContent={SIMULADO:'● Solo ventas simuladas',IMPORTADO:'● Solo ventas importadas',TODOS:'● Simulados + importados'}[fuente]||'● Fuente desconocida';
 const cobertura=$('dashboardCoverage');
 cobertura.textContent=info.aviso||'Comprobando cobertura de datos...';
 cobertura.classList.remove('is-warning','is-ok');
 cobertura.classList.add(info.hay_incompletos?'is-warning':'is-ok');
 if(d.kpis.crecimiento!==null&&d.kpis.crecimiento!==undefined){
   $('kpiGrowth').textContent=`${d.kpis.crecimiento>=0?'+':''}${d.kpis.crecimiento}% vs. período anterior equivalente`;
 } else if(info.hay_incompletos){
   $('kpiGrowth').textContent='Sin comparación: faltan períodos completos o cobertura confirmada';
 } else {
   $('kpiGrowth').textContent='Selecciona un período completo para comparar';
 }
 const months=d.mensual||[];
 const etiquetas=months.map(m=>m.etiqueta);
 // Un punto de mes parcial NO se conecta a la línea histórica de meses completos.
 // Así el usuario ve la cifra pero no interpreta un CSV aislado como una caída de demanda.
 const completos=months.map(m=>m.estado==='COMPLETO'?Number(m.ventas):null);
 const incompletos=months.map(m=>m.estado==='COMPLETO'?null:Number(m.ventas));
 const tieneAdvertencias=incompletos.some(v=>v!==null);
 buildChart('sales','salesChart','line',{
  labels:etiquetas,
  datasets:[
   {label:'Meses con cobertura simulada',data:completos,borderColor:'#6e68ff',backgroundColor:'rgba(98,94,244,.10)',borderWidth:2.6,tension:.28,fill:true,spanGaps:false,pointRadius:months.length>25?0:2.5,pointHoverRadius:5},
   ...(tieneAdvertencias?[{label:'Cobertura parcial / no verificada',data:incompletos,borderColor:'#f2b15e',backgroundColor:'#f2b15e',borderWidth:2.3,borderDash:[5,5],tension:.10,fill:false,spanGaps:false,pointRadius:5,pointHoverRadius:7}]:[])
  ]
 },{plugins:{
  legend:{display:tieneAdvertencias,position:'top',labels:{color:'#aab2cb',font:{size:10},usePointStyle:true}},
  tooltip:{callbacks:{
   label:ctx=>`${ctx.dataset.label}: ${money(ctx.parsed.y)}`,
   afterLabel:ctx=>months[ctx.dataIndex]?.razon||''
  }}
 }});
 const cats=d.categorias||[];
 buildChart('categories','categoryChart','doughnut',{labels:cats.map(x=>x.nombre),datasets:[{label:'Ventas netas',data:cats.map(x=>x.ventas),backgroundColor:colors.slice(0,cats.length),borderWidth:0,hoverOffset:5}]},{cutout:'66%'});
 const regs=d.regiones||[];
 buildChart('regions','regionChart','bar',{labels:regs.map(x=>x.nombre),datasets:[{label:'Ventas netas',data:regs.map(x=>x.ventas),backgroundColor:colors[0],borderRadius:6}]},{plugins:{legend:{display:false}},indexAxis:'y'});
 $('topProductsBody').innerHTML=d.top.length?d.top.map(p=>`<tr><td>${escapeHtml(p.nombre)}</td><td>${escapeHtml(p.sku)}</td><td>${number(p.unidades)}</td><td><b>${money(p.ventas)}</b></td></tr>`).join(''):'<tr><td colspan="4">No se encontraron datos para estos filtros.</td></tr>';
}

async function loadPareto(){
 const p=new URLSearchParams({desde:$('abcFrom').value,hasta:$('abcTo').value,origen:$('abcOrigin').value});
 const data=await api('/api/analisis/abc?'+p);
 const {resumen:r,productos}=data;
 $('abcTotal').textContent=money(r.total);
 $('abcCountA').textContent=number(r.conteos.A);
 $('abcShareA').textContent=r.total?`${r.porcentaje_a.toFixed(2)} %`:'Sin ventas';
 $('abcSold').textContent=`${r.productos_con_ventas} / ${r.productos_catalogo}`;
 $('abcPeriod').textContent=`${data.filtros.desde} · ${data.filtros.hasta} · ${data.filtros.origen}`;
 $('abcTableBody').innerHTML=productos.map(x=>`<tr><td>${escapeHtml(x.producto)}</td><td>${escapeHtml(x.sku)}</td><td>${escapeHtml(x.categoria)}</td><td>${money(x.ingresos)}</td><td>${x.participacion.toFixed(2)} %</td><td>${x.porcentaje_acumulado.toFixed(2)} %</td><td><span class="abc-pill abc-${x.clase}">${x.clase}</span></td></tr>`).join('');
 const top=productos.slice(0,15);
 if(state.charts.abc){state.charts.abc.destroy();delete state.charts.abc;}
 if(typeof Chart!=='undefined' && r.total>0) {
  state.charts.abc=new Chart($('abcChart'),{type:'bar',data:{labels:top.map(x=>x.producto),datasets:[
   {type:'bar',label:'Ingresos netos (S/)',data:top.map(x=>x.ingresos),backgroundColor:top.map(x=>x.clase==='A'?'#625ef4':x.clase==='B'?'#17b99d':'#9ea6b8'),borderRadius:5,yAxisID:'y'},
   {type:'line',label:'Acumulado (%)',data:top.map(x=>x.porcentaje_acumulado),borderColor:'#f09a47',backgroundColor:'#f09a47',pointRadius:3,pointHoverRadius:5,tension:0.15,yAxisID:'yPercent'}
  ]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom',labels:{usePointStyle:true,font:{size:11}}},tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='y'?`${c.dataset.label}: ${money(c.raw)}`:`${c.dataset.label}: ${c.raw} %`}}},scales:{x:{grid:{display:false},ticks:{maxRotation:55,minRotation:30,font:{size:10}}},y:{beginAtZero:true,title:{display:true,text:'Ventas netas (S/)'},ticks:{callback:v=>Number(v).toLocaleString('es-PE')}},yPercent:{position:'right',beginAtZero:true,min:0,max:100,grid:{drawOnChartArea:false},title:{display:true,text:'Acumulado (%)'},ticks:{callback:v=>v+' %'}}}}});
 }
 const explain=r.total?
  `Los <b>${r.conteos.A} productos A</b> concentran <b>${r.porcentaje_a.toFixed(2)} %</b> de los ingresos netos de este período. Los cuatro primeros explican <b>${r.top4_pct.toFixed(2)} %</b>. Hay ${r.productos_catalogo-r.productos_con_ventas} productos sin ventas.`:
  'No hay ventas para el período y origen seleccionados. No es posible identificar productos prioritarios con esta muestra.';
 $('abcInsight').innerHTML=explain;
 $('abcActions').innerHTML=r.total?`<p><b>Grupo A:</b> vigilar su evolución de demanda y revisar periódicamente la disponibilidad.</p><p><b>Grupo B:</b> analizar si algún producto se acerca al umbral de mayor contribución.</p><p><b>Grupo C:</b> investigar causas de baja facturación antes de decidir si reducir inventario.</p>`:'Amplía las fechas o consulta otro origen de datos.';
}
async function loadAnomalias(){
 const qs=new URLSearchParams({desde:$('anomFrom').value,hasta:$('anomTo').value,origen:$('anomOrigin').value});
 if($('anomSku').value)qs.set('sku',$('anomSku').value);
 const data=await api('/api/anomalias?'+qs);
 const r=data.resumen;
 $('anomCount').textContent=number(r.alertas);
 $('anomHigh').textContent=number(r.picos);
 $('anomLow').textContent=number(r.caidas);
 $('anomWeeks').textContent=number(data.periodo.semanas_completas);
 const previous=$('anomSku').value;
 $('anomSku').innerHTML=data.catalogo.map(p=>`<option value="${escapeHtml(p.sku)}">${escapeHtml(p.producto)}</option>`).join('');
 $('anomSku').value=data.seleccionado||previous;
 $('anomMethod').textContent=data.metodologia;
 $('anomInsight').textContent=(r.evaluacion_suficiente?
   `Detectamos ${r.alertas} señales estadísticas en ${r.productos_con_alertas} productos activos; ${r.picos} picos y ${r.caidas} caídas. `:
   'No hay evidencia suficiente para una evaluación fiable. ')+data.advertencia;
 $('anomRows').innerHTML=data.alertas.length?data.alertas.map(x=>`<tr><td>${escapeHtml(x.semana)}</td><td>${escapeHtml(x.producto)}<small class="anom-sub">${escapeHtml(x.sku)}</small></td><td>${number(x.unidades)}</td><td>${number(x.base)}</td><td>${number(x.limite_inferior)} a ${number(x.limite_superior)}</td><td><span class="anom-flag ${x.tipo==='PICO'?'anom-up':'anom-down'}">${escapeHtml(x.tipo)}</span></td><td>${x.intensidad.toFixed(2)}×</td></tr>`).join(''):'<tr><td colspan="7">Sin señales detectables para el período y fuente seleccionados.</td></tr>';
 if(state.charts.anom){state.charts.anom.destroy();delete state.charts.anom;}
 if(typeof Chart==='undefined'||!data.serie.length)return;
 const serie=data.serie;
 state.charts.anom=new Chart($('anomChart'),{type:'line',data:{labels:serie.map(s=>s.semana),datasets:[
  {label:'Unidades observadas',data:serie.map(s=>s.unidades),borderColor:'#625ef4',backgroundColor:'#625ef4',tension:.15,pointRadius:serie.map(s=>s.anomalía?5:0),pointBackgroundColor:serie.map(s=>s.anomalía?'#e36e52':'#625ef4'),borderWidth:2.5},
  {label:'Mediana móvil (8 semanas)',data:serie.map(s=>s.base),borderColor:'#f09a47',borderDash:[5,5],pointRadius:0,tension:.15,borderWidth:2},
  {label:'Límite superior',data:serie.map(s=>s.superior),borderColor:'rgba(31,172,140,.45)',pointRadius:0,borderDash:[2,5],tension:.15,borderWidth:1}
 ]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{usePointStyle:true,font:{size:11}}},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${c.raw==null?'Sin referencia':number(c.raw)+' unidades'}`}}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:12,font:{size:10}}},y:{beginAtZero:true,title:{display:true,text:'Unidades / semana'},ticks:{callback:v=>number(v)}}}}});
}

function getVentasQuery(){const params=new URLSearchParams();const doc=$('ventaSearch').value.trim();if(doc)params.set('documento',doc);if($('ventasFrom').value)params.set('from',$('ventasFrom').value);if($('ventasTo').value)params.set('to',$('ventasTo').value);return params;}
async function loadVentas(){const qs=getVentasQuery();qs.set('page',state.ventasPage);qs.set('limit','20');const data=await api('/api/ventas?'+qs);
 state.ventasTotal=data.total;$('ventasCount').textContent=`${number(data.total)} registros encontrados`;
 $('ventasPage').textContent=`Página ${data.page} de ${Math.max(1,Math.ceil(data.total/20))}`;
 $('ventasPrev').disabled=state.ventasPage<=1;$('ventasNext').disabled=state.ventasPage*20>=data.total;
 $('ventasBody').innerHTML=data.items.length?data.items.map(x=>`<tr><td>${escapeHtml(x.fecha)}</td><td>${escapeHtml(x.numero_documento)}</td><td>${escapeHtml(x.producto)}</td><td>${escapeHtml(x.region)}</td><td>${number(x.cantidad)}</td><td>${money(x.importe_total)}</td><td><span class="badge ${x.origen_dato==='SIMULADO'?'sim':'import'}">${escapeHtml(x.origen_dato)}</span></td></tr>`).join(''):'<tr><td colspan="7">No hay registros con los filtros indicados.</td></tr>';
}
async function exportVentas(){const p=getVentasQuery();const response=await fetch('/api/ventas/export?'+p,{credentials:'same-origin'});
 if(!response.ok){toast('No se pudo exportar el archivo.',true);return;}
 const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='nova_ventas.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);toast('Exportación CSV generada (hasta 10 000 líneas).');
}
async function loadProductos(){const p=new URLSearchParams();if($('productSearch').value)p.set('q',$('productSearch').value);if($('productStatus').value)p.set('estado',$('productStatus').value);
 const d=await api('/api/productos?'+p);$('productosBody').innerHTML=d.items.length?d.items.map(x=>`<tr><td>${escapeHtml(x.sku)}</td><td>${escapeHtml(x.nombre)}</td><td>${escapeHtml(x.categoria)}</td><td>${money(x.precio_lista)}</td><td>${number(x.stock_actual)}</td><td><span class="badge ${x.estado==='ACTIVO'?'active':'inactive'}">${escapeHtml(x.estado)}</span></td></tr>`).join(''):'<tr><td colspan="6">No hay productos.</td></tr>';
}
async function loadImports(){const d=await api('/api/importaciones');$('importsBody').innerHTML=d.items.length?d.items.map(x=>`<tr><td>${escapeHtml(x.archivo_nombre)}</td><td><span class="badge ${x.estado==='COMPLETADA'?'active':x.estado==='FALLIDA'?'fail':'sim'}">${escapeHtml(x.estado)}</span></td><td>${number(x.total_aceptados)}</td><td>${number(x.total_rechazados)}</td><td>${new Date(x.iniciado_en).toLocaleString('es-PE')}</td><td><button data-error-id="${x.id_importacion}" class="btn tiny ghost">Ver errores</button></td></tr>`).join(''):'<tr><td colspan="6">Todavía no hay importaciones.</td></tr>';
}
async function showImportErrors(id){const d=await api(`/api/importaciones/${id}/errores`);const panel=$('importErrors');panel.classList.remove('hidden');panel.innerHTML=d.items.length?d.items.map(x=>`<div>Fila ${x.fila_numero}: <b>${escapeHtml(x.codigo_error)}</b> — ${escapeHtml(x.mensaje)}</div>`).join(''):'No hay errores de filas registrados para esta importación.';}
async function loadForecast(){const data=await api('/api/predicciones/resultados');state.forecast=data;const current=$('runsSelect').value;
 $('runsSelect').innerHTML=data.corridas.map(r=>`<option value="${r.id_corrida}" ${String(r.id_corrida)===current?'selected':''}>#${r.id_corrida} · ${escapeHtml(r.nivel)} · ${escapeHtml(r.estado)}</option>`).join('');
 if(data.id_corrida){$('runsSelect').value=data.id_corrida;renderForecast(data);}else{$('forecastEmpty').classList.remove('hidden');$('forecastResults').classList.add('hidden');}
}
async function fetchRun(){const id=$('runsSelect').value;if(!id)return;const data=await api('/api/predicciones/resultados?id_corrida='+encodeURIComponent(id));state.forecast=data;renderForecast(data);}
function renderForecast(data){const predictions=data.predicciones||[];if(!predictions.length){$('forecastEmpty').classList.remove('hidden');$('forecastResults').classList.add('hidden');return;}
 $('forecastEmpty').classList.add('hidden');$('forecastResults').classList.remove('hidden');const old=$('seriesSelect').value;const series=[...new Set(predictions.map(p=>p.serie))];
 $('seriesSelect').innerHTML=series.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');if(series.includes(old))$('seriesSelect').value=old;renderForecastSeries();}
function renderForecastSeries(){const data=state.forecast;if(!data)return;const series=$('seriesSelect').value;const rows=data.predicciones.filter(p=>p.serie===series);
 const metrics=data.metricas.filter(m=>m.serie===series);const base=metrics.find(m=>m.es_linea_base);const rf=metrics.find(m=>m.modelo==='RANDOM_FOREST');
 const winners=rows.find(p=>p.tipo==='FUTURO')?.modelo||'—';
 $('forecastMetrics').innerHTML=[['Modelo elegido',winners],['WAPE baseline',base?.wape==null?'N/D':Number(base.wape).toFixed(2)+'%'],['WAPE Random Forest',rf?.wape==null?'N/D':Number(rf.wape).toFixed(2)+'%'],['MAE modelo',Number((metrics.find(m=>m.modelo===winners)||{}).mae||0).toFixed(2)]].map(([k,v])=>`<div class="metric-pill"><small>${escapeHtml(k)}</small><b>${escapeHtml(v)}</b></div>`).join('');
 buildChart('forecast','forecastChart','line',{labels:rows.map(x=>x.periodo),datasets:[{label:'Demanda real (unidades)',data:rows.map(x=>x.tipo==='PRUEBA'?Number(x.valor_real):null),borderColor:colors[1],tension:.25,spanGaps:false},{label:'Predicción (unidades)',data:rows.map(x=>Number(x.valor_predicho)),borderColor:colors[0],borderDash:[6,4],tension:.25,spanGaps:false}]},{plugins:{legend:{display:true,position:'top'}}});
 $('forecastRows').innerHTML=rows.map(x=>`<tr><td>${escapeHtml(x.periodo)}</td><td><span class="badge ${x.tipo==='FUTURO'?'sim':'import'}">${escapeHtml(x.tipo)}</span></td><td>${x.valor_real==null?'—':number(x.valor_real)}</td><td>${number(x.valor_predicho)}</td><td>${escapeHtml(x.modelo)}</td></tr>`).join('');}

// Fases 6+7: reportes de decisión explicables. Nunca genera conclusiones por IA sin evidencia.
function intCsvSafe(value){
 const s=String(value??'');
 return /^[\s]*[=+@-]/.test(s)?"'"+s:s;
}
function intCSV(rows){
 const fields=['Producto','SKU','ABC','Ingresos PEN','Unidades','Participación %','Señal','WAPE %','Prioridad','Acción','Motivo'];
 const csv=[fields,...rows.map(x=>[x.producto,x.sku,x.clase,x.ingresos,x.unidades,x.participacion,
   x.senal?x.senal.tipo:'SIN SEÑAL',x.pronostico?x.pronostico.wape:'SIN EVALUACION',x.prioridad,x.accion,x.motivo])];
 return '\uFEFF'+csv.map(row=>row.map(col=>'"'+intCsvSafe(col).replaceAll('"','""')+'"').join(';')).join('\r\n');
}
function intDownload(content,filename,type){
 const b=new Blob([content],{type}),url=URL.createObjectURL(b),a=document.createElement('a');
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function loadInteligencia(){
 const qs=new URLSearchParams({desde:$('intFrom').value,hasta:$('intTo').value,origen:$('intOrigin').value});
 const d=await api('/api/inteligencia/resumen?'+qs);state.inteligenciaData=d;
 $('intSales').textContent=money(d.resumen.ventas_netas);
 $('intClassA').textContent=number(d.resumen.grupo_a);
 $('intFlags').textContent=d.resumen.evaluacion_anomalias?number(d.resumen.alertas):'N/D';
 $('intUrgent').textContent=d.resumen.evaluacion_anomalias?number(d.resumen.alertas_prioritarias):'N/D';
 $('intMeta').textContent=`Fuente: ${d.filtros.origen}. ${d.resumen.productos_con_ventas}/${d.resumen.productos} productos con ventas. ${d.resumen.corrida_id?'Pronóstico #'+d.resumen.corrida_id:'Sin modelo comparable'}. Las recomendaciones no son diagnósticos confirmados.`;
 $('intWarnings').textContent=d.advertencias.join(' · ');
 const clases=['A','B','C'],totales=clases.map(c=>d.acciones.filter(x=>x.clase===c).reduce((v,x)=>v+x.ingresos,0));
 if(state.charts.intAbc)state.charts.intAbc.destroy();
 if(typeof Chart!=='undefined')state.charts.intAbc=new Chart($('intAbcChart'),{type:'doughnut',
  data:{labels:clases.map((c,i)=>`Grupo ${c}`),datasets:[{label:'Ingresos netos',data:totales,backgroundColor:['#625ef4','#20b99e','#8d96ab'],borderWidth:0}]},
  options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:ctx=>`${ctx.label}: ${money(ctx.raw)}`}}}}});
 renderIntRows();
}
function renderIntRows(){
 const d=state.inteligenciaData;if(!d)return;
 const selected=$('intPriority').value;
 const rows=d.acciones.filter(x=>selected==='TODAS'||x.prioridad===selected);
 $('intRows').innerHTML=rows.length?rows.map(x=>`<tr>
  <td><button type="button" class="int-product-button" data-evidence-sku="${escapeHtml(x.sku)}">${escapeHtml(x.producto)}</button><small class="int-inline-sku">${escapeHtml(x.sku)}</small></td>
  <td><span class="abc-pill abc-${x.clase}">${x.clase}</span></td>
  <td>${money(x.ingresos)}</td><td>${x.senal?`<span class="anom-flag ${x.senal.tipo==='CAIDA'?'anom-down':'anom-up'}">${escapeHtml(x.senal.tipo)}</span>`:'—'}</td>
  <td>${x.pronostico?Number(x.pronostico.wape).toFixed(2)+' %':'N/D'}</td>
  <td><span class="int-priority ${escapeHtml(x.prioridad)}">${escapeHtml(x.prioridad)}</span></td><td class="int-action">${escapeHtml(x.accion)}</td></tr>`).join(''):'<tr><td colspan="7">No hay productos en este filtro.</td></tr>';
 if(rows.length)renderIntEvidence(rows[0].sku);else $('intEvidence').textContent='No hay productos disponibles para esta prioridad.';
}
function renderIntEvidence(sku){
 const x=state.inteligenciaData?.acciones.find(r=>r.sku===sku);if(!x)return;
 $('intEvidence').innerHTML=`<div class="int-evidence-heading"><span class="abc-pill abc-${x.clase}">CLASE ${x.clase}</span><strong>${escapeHtml(x.producto)}</strong><span class="int-priority ${escapeHtml(x.prioridad)}">${escapeHtml(x.prioridad)}</span></div>
 <p>${escapeHtml(x.motivo)}</p>
 <ul>${x.evidencias.map(t=>`<li>${escapeHtml(t)}</li>`).join('')}</ul>
 <div class="info-note"><b>Acción sugerida para investigar:</b> ${escapeHtml(x.accion)}</div>
 <p class="int-small">Análisis académico, no confirmación de causa ni recomendación automática de reposición.</p>`;
}
async function loadPowerBI(){
 const d=await api('/api/powerbi/estado');
 const ok=d.privilegios?.puede_leer_hechos===true && d.privilegios?.puede_leer_tabla_base===false;
 $('biStatus').innerHTML=`<b>${ok?'✓ Vistas PostgreSQL disponibles para nova_bi':'Revisar los permisos del rol nova_bi'}</b><br>Hechos: ${number(d.conteos.lineas)} líneas · Productos: ${number(d.conteos.productos)} · Vistas: ${d.vistas.length}.<br><small>Esto NO confirma que Power BI Desktop esté conectado ni que exista un informe publicado.</small>`;
}
async function loadUsers(){const d=await api('/api/admin/usuarios');$('usersBody').innerHTML=d.items.map(u=>`<tr><td>${escapeHtml(u.nombre)}</td><td>${escapeHtml(u.email)}</td><td>${escapeHtml(u.rol)}</td><td><span class="badge ${u.activo?'active':'inactive'}">${u.activo?'Activo':'Inactivo'}</span></td><td><button data-user-id="${u.id_usuario}" data-user-active="${u.activo}" class="btn tiny ghost" ${u.id_usuario===state.user.id?'disabled title="Tu cuenta"':''}>${u.activo?'Desactivar':'Activar'}</button></td></tr>`).join('');}
async function toggleUser(id,activo){await api('/api/admin/usuarios/'+id,{method:'PATCH',body:{activo:!activo}});toast('Usuario actualizado.');await loadUsers();}
function wireEvents(){
 $('showRegister').addEventListener('click',()=>{$('loginForm').classList.add('hidden');$('registerForm').classList.remove('hidden');$('authIntro').classList.add('hidden');$('showRegister').classList.add('hidden');$('registrationInfo').classList.add('hidden');document.querySelector('.login-help').classList.add('hidden');});
 $('backToLogin').addEventListener('click',()=>{$('registerForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('showRegister').classList.remove('hidden');$('authIntro').classList.remove('hidden');$('registrationInfo').classList.remove('hidden');$('authIntro').classList.remove('hidden');$('registrationInfo').classList.remove('hidden');document.querySelector('.login-help').classList.remove('hidden');});
 $('registerForm').addEventListener('submit',async e=>{e.preventDefault();const p=$('registerPassword').value;if(p!==$('registerConfirm').value)return toast('Las contraseñas no coinciden.',true);$('registerBtn').disabled=true;try{const d=await api('/api/auth/register',{method:'POST',body:{nombre:$('registerName').value,email:$('registerEmail').value,password:p,codigo:$('registerInvite').value}});$('registerForm').reset();showApp(d.user);toast('¡Bienvenido! Tu cuenta de analista está lista.');}catch(err){toast(err.message,true);}finally{$('registerBtn').disabled=false;}});
 $('loginForm').addEventListener('submit',async e=>{e.preventDefault();$('loginBtn').disabled=true;try{const d=await api('/api/auth/login',{method:'POST',body:{email:$('loginEmail').value,password:$('loginPassword').value}});$('loginPassword').value='';showApp(d.user);}catch(err){toast(err.message,true);}finally{$('loginBtn').disabled=false;}});
 $('logoutBtn').addEventListener('click',async()=>{try{await api('/api/auth/logout',{method:'POST',body:{}});}catch{}showLogin();});
 document.querySelectorAll('.nav-link').forEach(link=>link.addEventListener('click',()=>switchView(link.dataset.view)));
 $('menuToggle').addEventListener('click',()=>$('sidebar').classList.toggle('shown'));
 $('biCheck').addEventListener('click',()=>loadPowerBI().catch(x=>toast(x.message,true)));
 $('intFilters').addEventListener('submit',e=>{e.preventDefault();loadInteligencia().catch(x=>toast(x.message,true));});
 $('intPriority').addEventListener('change',renderIntRows);
 $('intRows').addEventListener('click',e=>{const b=e.target.closest('[data-evidence-sku]');if(b)renderIntEvidence(b.dataset.evidenceSku);});
 $('intExportCsv').addEventListener('click',()=>{if(!state.inteligenciaData)return toast('Ejecuta el análisis primero.',true);intDownload(intCSV(state.inteligenciaData.acciones),'nova_decisiones.csv','text/csv;charset=utf-8');});
 $('intExportJson').addEventListener('click',()=>{if(!state.inteligenciaData)return toast('Ejecuta el análisis primero.',true);intDownload(JSON.stringify(state.inteligenciaData,null,2),'nova_evidencia.json','application/json');});
 $('anomFilters').addEventListener('submit',e=>{e.preventDefault();loadAnomalias().catch(x=>toast(x.message,true));});
 $('anomSku').addEventListener('change',()=>loadAnomalias().catch(x=>toast(x.message,true)));
 $('abcFilters').addEventListener('submit',e=>{e.preventDefault();loadPareto().catch(x=>toast(x.message,true));});
 $('dashboardFilters').addEventListener('submit',e=>{e.preventDefault();loadDashboard().catch(x=>toast(x.message,true));});
 $('refreshDashboard').addEventListener('click',()=>loadDashboard().catch(x=>toast(x.message,true)));
 $('resetFilters').addEventListener('click',()=>{$('dashboardFilters').reset();loadDashboard().catch(x=>toast(x.message,true));});
 $('ventasFilters').addEventListener('submit',e=>{e.preventDefault();state.ventasPage=1;loadVentas().catch(x=>toast(x.message,true));});
 $('ventasClear').addEventListener('click',()=>{$('ventasFilters').reset();state.ventasPage=1;loadVentas().catch(x=>toast(x.message,true));});
 $('ventasPrev').addEventListener('click',()=>{state.ventasPage--;loadVentas().catch(x=>toast(x.message,true));});
 $('ventasNext').addEventListener('click',()=>{state.ventasPage++;loadVentas().catch(x=>toast(x.message,true));});
 $('exportVentas').addEventListener('click',()=>exportVentas().catch(x=>toast(x.message,true)));
 $('productFilters').addEventListener('submit',e=>{e.preventDefault();loadProductos().catch(x=>toast(x.message,true));});
 $('uploadCsv').addEventListener('change',()=>{$('uploadFilename').textContent=$('uploadCsv').files[0]?.name||'Haz clic para buscarlo';});
 $('uploadForm').addEventListener('submit',async e=>{e.preventDefault();const file=$('uploadCsv').files[0];if(!file)return toast('Selecciona un CSV.',true);const form=new FormData();form.append('archivo',file);$('uploadBtn').disabled=true;$('uploadBtn').textContent='Procesando...';try{const d=await api('/api/importaciones',{method:'POST',body:form});toast(`Carga finalizada. Aceptadas: ${d.total_aceptados}, rechazadas: ${d.total_rechazados}.`);$('uploadForm').reset();$('uploadFilename').textContent='Haz clic para buscarlo';await loadImports();}catch(x){toast(x.message,true);await loadImports().catch(()=>{});}finally{$('uploadBtn').disabled=false;$('uploadBtn').textContent='Procesar archivo';}});
 $('reloadImports').addEventListener('click',()=>loadImports().catch(x=>toast(x.message,true)));
 $('importsBody').addEventListener('click',e=>{const b=e.target.closest('[data-error-id]');if(b)showImportErrors(b.dataset.errorId).catch(x=>toast(x.message,true));});
 $('forecastForm').addEventListener('submit',async e=>{e.preventDefault();$('forecastBtn').disabled=true;$('forecastBtn').textContent='Calculando modelos...';try{const d=await api('/api/predicciones/ejecutar',{method:'POST',body:{nivel:$('forecastLevel').value}});toast(`Pronóstico #${d.id_corrida}: ${d.series_procesadas} series evaluadas.`);await loadForecast();}catch(x){toast(x.message,true);}finally{$('forecastBtn').disabled=state.user?.rol!=='admin';$('forecastBtn').textContent='⌁ Ejecutar predicción';}});
 $('runsSelect').addEventListener('change',()=>fetchRun().catch(x=>toast(x.message,true)));
 $('seriesSelect').addEventListener('change',renderForecastSeries);
 $('userForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/admin/usuarios',{method:'POST',body:{nombre:$('newUserName').value,email:$('newUserEmail').value,password:$('newUserPassword').value,rol:$('newUserRole').value}});toast('Usuario creado.');$('userForm').reset();await loadUsers();}catch(x){toast(x.message,true);}});
 $('usersBody').addEventListener('click',e=>{const b=e.target.closest('[data-user-id]');if(b)toggleUser(b.dataset.userId,b.dataset.userActive==='true').catch(x=>toast(x.message,true));});
}
window.addEventListener('DOMContentLoaded',async()=>{wireEvents();try{const cfg=await api('/api/auth/config');window.novaRegistrationEnabled=Boolean(cfg.registro_habilitado);$('showRegister').classList.toggle('hidden',!cfg.registro_habilitado);$('registrationInfo').classList.toggle('hidden',!cfg.registro_habilitado);$('inviteWrap').classList.toggle('hidden',!cfg.requiere_invitacion);$('registerInvite').required=Boolean(cfg.requiere_invitacion);}catch{}try{const d=await api('/api/auth/me');showApp(d.user);}catch{showLogin();}});
