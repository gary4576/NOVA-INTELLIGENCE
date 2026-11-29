const bcrypt=require('bcryptjs');const readline=require('node:readline');const db=require('../src/db');
function ask(question,hidden=false){
  if(!hidden) return new Promise(resolve=>{
    const rl=readline.createInterface({input:process.stdin,output:process.stdout});
    rl.question(question,answer=>{rl.close();resolve(answer);});
  });
  return new Promise(resolve=>{
    process.stdout.write(question);
    let secret='';
    if(process.stdin.isTTY&&process.stdin.setRawMode){
      process.stdin.setRawMode(true);
      process.stdin.resume();process.stdin.setEncoding('utf8');
      function onKey(char){
        if(char==='\u0003'){process.stdin.setRawMode(false);process.stdout.write('\n');process.exit(1);}
        if(char==='\r'||char==='\n'){process.stdin.removeListener('data',onKey);process.stdin.setRawMode(false);process.stdout.write('\n');resolve(secret);return;}
        if(char==='\u007f'||char==='\b'){secret=secret.slice(0,-1);return;}
        if(char.length===1&&char>=' ') secret+=char;
      }
      process.stdin.on('data',onKey);
    }else{
      const rl=readline.createInterface({input:process.stdin,output:process.stdout});
      rl.question('',answer=>{rl.close();resolve(answer);});
    }
  });
}
(async()=>{try{
 console.log('Creación inicial del usuario administrador (no compartas la contraseña).');
 const nombre=(await ask('Nombre: ')).trim();const email=(await ask('Correo: ')).trim().toLowerCase();
 const pass=await ask('Contraseña (mínimo 12 caracteres; no se muestra): ',true);
 if(!nombre||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||pass.length<12)throw new Error('Nombre, correo o contraseña inválidos.');
 const hash=await bcrypt.hash(pass,12);
 const r=await db.query(`INSERT INTO auth.usuarios(email,nombre,password_hash,id_rol) SELECT $1,$2,$3,id_rol FROM auth.roles WHERE nombre='admin' RETURNING id_usuario,email`,[email,nombre,hash]);
 console.log('Administrador creado:',r.rows[0].email);
 }catch(err){console.error('No se creó el administrador:',err.message);process.exitCode=1;}finally{await db.pool.end();}})();
