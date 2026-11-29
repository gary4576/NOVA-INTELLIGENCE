const db=require('../src/db');
(async()=>{try{
 const q=await db.query(`SELECT current_user AS usuario,current_database() AS base,(SELECT count(*) FROM dw.fact_ventas) AS ventas,(SELECT count(*) FROM auth.usuarios) AS usuarios`);
 console.table(q.rows);console.log('Conexión y consultas: OK');
 }catch(e){console.error('ERROR:',e.message);process.exitCode=1;}finally{await db.pool.end();}})();
