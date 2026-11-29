'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {registrationInput,ROLE}=require('../src/services/registration');
test('el registro público asigna siempre analista, incluso si solicitan admin',()=>{
 const r=registrationInput({nombre:'  Ana Nova ',email:' ANA@EXAMPLE.COM ',password:'unacontrasena-12345',rol:'admin',id_rol:1});
 assert.equal(r.rol,'analista');assert.equal(ROLE,'analista');assert.equal(r.nombre,'Ana Nova');assert.equal(r.email,'ana@example.com');
 assert.equal(Object.hasOwn(r,'id_rol'),false);
});
test('rechaza contraseñas cortas, correos mal formados y nombres vacíos',()=>{
 for(const d of [
  {nombre:'A',email:'a@ejemplo.com',password:'abcdefghijkl'},
  {nombre:'Ana',email:'invalido',password:'abcdefghijkl'},
  {nombre:'Ana',email:'a@ejemplo.com',password:'123'}
 ])assert.throws(()=>registrationInput(d),/contraseña|correo/i);
});
test('acepta contraseña larga y nunca devuelve el rol enviado',()=>{
 const data=registrationInput({nombre:'Analista',email:'x@y.pe',password:'abc123!?abc123!?',rol:'admin'});
 assert.equal(data.rol,'analista');assert.equal(data.email,'x@y.pe');
});
