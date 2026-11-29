const jwt=require('jsonwebtoken');
const crypto=require('node:crypto');
const config=require('../config');
const db=require('../db');
const COOKIE='nova_session';
const CSRF='nova_csrf';
function hash(s){return crypto.createHash('sha256').update(s).digest('hex');}
function issueSession(res,user){
  const csrf=crypto.randomBytes(32).toString('hex');
  const token=jwt.sign({sub:String(user.id_usuario),role:user.rol,csrfHash:hash(csrf)},config.jwtSecret,{expiresIn:'8h',issuer:'nova-intelligence'});
  const common={sameSite:'strict',secure:config.isProduction,path:'/'};
  res.cookie(COOKIE,token,{...common,httpOnly:true,maxAge:8*60*60*1000});
  res.cookie(CSRF,csrf,{...common,httpOnly:false,maxAge:8*60*60*1000});
}
function clearSession(res){for (const c of [COOKIE,CSRF])res.clearCookie(c,{path:'/',sameSite:'strict',secure:config.isProduction});}
async function authenticate(req,res,next){
  try {
    const token=req.cookies?.[COOKIE];
    if(!token)return res.status(401).json({error:'Debes iniciar sesión.'});
    const claims=jwt.verify(token,config.jwtSecret,{issuer:'nova-intelligence'});
    const userId=Number(claims.sub);
    const check=await db.query('SELECT u.activo,r.nombre AS rol FROM auth.usuarios u JOIN auth.roles r ON r.id_rol=u.id_rol WHERE u.id_usuario=$1',[userId]);
    if(!check.rows[0]?.activo || check.rows[0].rol!==claims.role)return res.status(401).json({error:'Cuenta desactivada o permisos modificados. Inicia sesión nuevamente.'});
    req.auth={id:userId,role:claims.role,csrfHash:claims.csrfHash};
    next();
  }catch(err){
    if(err.name!=='JsonWebTokenError'&&err.name!=='TokenExpiredError')return next(err);
    return res.status(401).json({error:'Sesión vencida. Inicia sesión nuevamente.'});
  }
}
function requireRole(...roles){return (req,res,next) => roles.includes(req.auth?.role)?next():res.status(403).json({error:'No tienes permiso para realizar esta acción.'});}
function requireCsrf(req,res,next){
  if(['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const header=req.get('x-csrf-token')||'';
  const cookie=req.cookies?.[CSRF]||'';
  if(!header || !cookie || header!==cookie || hash(header)!==req.auth?.csrfHash) return res.status(403).json({error:'Token CSRF incorrecto.'});
  next();
}
function enforceOrigin(req,res,next){
  if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
  const origin=req.get('Origin');
  if(origin){
    try {const parsed=new URL(origin); const expected=config.publicOrigin || `${req.protocol}://${req.get('host')}`; if(parsed.origin!==expected)return res.status(403).json({error:'Origen no autorizado.'});}
    catch{return res.status(403).json({error:'Origen inválido.'});}
  }
  next();
}
module.exports={issueSession,clearSession,authenticate,requireRole,requireCsrf,enforceOrigin};
