const express=require('express');
const bcrypt=require('bcryptjs');
const {rateLimit}=require('express-rate-limit');
const db=require('../db');const config=require('../config');const {registrationInput,ROLE}=require('../services/registration');
const {asyncHandler}=require('../middleware/util');
const {issueSession,clearSession,authenticate,requireCsrf}=require('../middleware/auth');
const router=express.Router();
const registerLimiter=rateLimit({windowMs:60*60*1000,limit:6,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Demasiados registros desde esta conexión. Intenta más tarde.'}});
const limiter=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Demasiados intentos. Intenta en 15 minutos.'}});
router.get('/config',(_req,res)=>{res.set('Cache-Control','no-store');res.json({registro_habilitado:config.registrationEnabled,requiere_invitacion:Boolean(config.registrationInvite)});});
router.post('/register',registerLimiter,asyncHandler(async(req,res)=>{
  if(!config.registrationEnabled)return res.status(403).json({error:'El registro está desactivado.'});
  const {nombre,email,password,codigo}=registrationInput(req.body);
  if(config.registrationInvite){
    const crypto=require('node:crypto');
    const a=crypto.createHash('sha256').update(config.registrationInvite).digest();
    const b=crypto.createHash('sha256').update(codigo).digest();
    if(!crypto.timingSafeEqual(a,b))return res.status(403).json({error:'Código de invitación incorrecto.'});
  }
  const digest=await bcrypt.hash(password,12);
  let result;
  try {
    result=await db.query(`INSERT INTO auth.usuarios(nombre,email,password_hash,id_rol)
      SELECT $1,$2,$3,id_rol FROM auth.roles WHERE nombre='analista'
      RETURNING id_usuario,nombre,email,activo`,[nombre,email,digest]);
  }catch(e){if(e.code==='23505')return res.status(409).json({error:'Ese correo ya está registrado. Inicia sesión.'});throw e;}
  if(!result.rows[0])return res.status(503).json({error:'No está configurado el rol analista.'});
  const user={id_usuario:result.rows[0].id_usuario,nombre,email,rol:ROLE};
  issueSession(res,user);
  res.status(201).json({user:{id:user.id_usuario,nombre:user.nombre,email:user.email,rol:'analista'},mensaje:'Cuenta de analista creada.'});
}));
router.post('/login',limiter,asyncHandler(async(req,res)=>{
  const email=String(req.body?.email||'').trim().toLowerCase();const password=String(req.body?.password||'');
  if(!/^\S+@\S+\.\S+$/.test(email)||!password||password.length>200)return res.status(400).json({error:'Escribe tu correo y contraseña.'});
  const result=await db.query('SELECT u.id_usuario,u.email,u.nombre,u.password_hash,u.activo,u.intentos_fallidos,u.bloqueado_hasta,r.nombre AS rol FROM auth.usuarios u JOIN auth.roles r ON r.id_rol=u.id_rol WHERE lower(u.email)=$1',[email]);
  const user=result.rows[0];
  // Realizar una comparación incluso si el correo no existe para mitigar diferencias de tiempo.
  const placeholder='$2a$12$uq5X7wyuCWxc4LdKjGG0PugZjrzK1h6dM32czifhB9VNnmON1WP3W';
  const matches=await bcrypt.compare(password,user?.password_hash||placeholder);
  if(!user||!user.activo)return res.status(401).json({error:'Credenciales incorrectas.'});
  if(user.bloqueado_hasta && new Date(user.bloqueado_hasta)>new Date())return res.status(423).json({error:'Cuenta bloqueada temporalmente. Intenta más tarde.'});
  if(!matches){
    await db.query(`UPDATE auth.usuarios SET intentos_fallidos=intentos_fallidos+1,bloqueado_hasta=CASE WHEN intentos_fallidos+1>=5 THEN NOW()+INTERVAL '15 minutes' ELSE bloqueado_hasta END WHERE id_usuario=$1`,[user.id_usuario]);
    return res.status(401).json({error:'Credenciales incorrectas.'});
  }
  await db.query('UPDATE auth.usuarios SET intentos_fallidos=0,bloqueado_hasta=NULL,ultimo_login=now() WHERE id_usuario=$1',[user.id_usuario]);
  issueSession(res,user);
  res.json({user:{id:user.id_usuario,nombre:user.nombre,email:user.email,rol:user.rol}});
}));
router.get('/me',authenticate,asyncHandler(async(req,res)=>{
  const r=await db.query('SELECT u.id_usuario,u.email,u.nombre,u.activo,r.nombre AS rol FROM auth.usuarios u JOIN auth.roles r ON r.id_rol=u.id_rol WHERE u.id_usuario=$1',[req.auth.id]);
  const u=r.rows[0];if(!u?.activo)return res.status(401).json({error:'Cuenta inactiva.'});
  // Respetar cambios de rol aunque el token siga vivo.
  if(u.rol!==req.auth.role)return res.status(401).json({error:'Los permisos cambiaron. Vuelve a iniciar sesión.'});
  res.json({user:{id:u.id_usuario,nombre:u.nombre,email:u.email,rol:u.rol}});
}));
router.post('/logout',authenticate,requireCsrf,(_req,res)=>{clearSession(res);res.json({ok:true});});
module.exports=router;
