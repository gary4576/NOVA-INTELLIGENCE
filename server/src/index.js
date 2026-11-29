const app=require('./app');const db=require('./db');const config=require('./config');
(async()=>{
 try{await db.query('SELECT 1 FROM auth.roles LIMIT 1');}
 catch(e){console.error('\nNo fue posible acceder a PostgreSQL con nova_app.');console.error('Verifica Fase 2, passwords.sql y .env.\nDetalle:',e.message);process.exit(1);}
 const server=app.listen(config.port,config.bindHost,()=>console.log(`NOVA Intelligence → escuchando en ${config.bindHost}:${config.port}`));
 const shutdown=()=>server.close(()=>db.pool.end().finally(()=>process.exit(0)));
 process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
})();
