'use strict';
const ROLE='analista'; // El registro público jamás puede crear administradores.
function registrationInput(data){
 const nombre=typeof data?.nombre==='string'?data.nombre.trim():'';
 const email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
 const password=typeof data?.password==='string'?data.password:'';
 const codigo=typeof data?.codigo==='string'?data.codigo:'';
 if(nombre.length<2||nombre.length>100||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||password.length<12||password.length>128||Buffer.byteLength(password,'utf8')>256)
  throw Object.assign(new Error('Escribe tu nombre, un correo válido y una contraseña de 12 a 128 caracteres.'),{status:400});
 return {nombre,email,password,codigo,rol:ROLE};
}
module.exports={registrationInput,ROLE};
