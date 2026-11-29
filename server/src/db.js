const {Pool} = require('pg');
const config = require('./config');
const pool = new Pool(config.pg);
pool.on('error',err => console.error('[PostgreSQL] Error inesperado:',err.message));
async function query(sql,values=[]) {return pool.query(sql,values);}
async function transaction(work) {
  const client=await pool.connect();
  try {await client.query('BEGIN'); const result=await work(client); await client.query('COMMIT'); return result;}
  catch(err) {await client.query('ROLLBACK');throw err;}
  finally {client.release();}
}
module.exports={pool,query,transaction};
