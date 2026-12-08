import {env} from 'cloudflare:workers';
import {getSessionUser} from '@/lib/owner-session';
import {getPvgisEstimate,resolveCoords,PVGIS_SOURCE} from '@/lib/pvgis';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
// Consulta complementar PVGIS (estimativa de geração pela localização).
// Autenticada como as demais ferramentas internas do dono (/api/tariffs,
// /api/fio-b): é apoio à simulação interna, não um serviço público — assim
// evitamos abuso da cota pública do PVGIS e envenenamento do cache.
// Falha do PVGIS nunca vira 500: retorna {disponivel:false} e a simulação
// atual segue intacta.
const headers={'Cache-Control':'private,max-age=3600','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 if(!await getSessionUser(request))return Response.json({error:'Entre na sua conta para consultar a estimativa PVGIS.'},{status:401,headers});
 const params=new URL(request.url).searchParams;
 const kwp=Number(params.get('kwp'));
 if(!Number.isFinite(kwp)||kwp<=0||kwp>1000)return Response.json({disponivel:false,error:'Informe a potência do sistema (kwp) entre 0 e 1000.'},{status:400,headers});
 const latRaw=params.get('lat'),lonRaw=params.get('lon');
 const coords=resolveCoords({municipio:params.get('municipio'),lat:latRaw===null?null:Number(latRaw),lon:lonRaw===null?null:Number(lonRaw)});
 if(!coords)return Response.json({disponivel:false,error:'Município fora do mapa atendido e sem coordenadas. Informe lat/lon ou um município atendido.'},{status:400,headers});
 try{
  const db=env.DB?(env.DB as unknown as ImportDB):null;
  const result=await getPvgisEstimate(db,coords,kwp);
  if(!result)return Response.json({disponivel:false,fonte:PVGIS_SOURCE,note:'Estimativa PVGIS indisponível agora. A previsão adotada na simulação não foi alterada.'},{headers});
  const e=result.estimate;
  return Response.json({disponivel:true,fonte:'PVGIS',fonteDescricao:PVGIS_SOURCE,geracaoAnualKwh:e.geracaoAnualKwh,geracaoMensalKwh:e.geracaoMensalKwh,irradiacaoAnualKwhM2:e.irradiacaoAnualKwhM2,irradiacaoMensalKwhM2:e.irradiacaoMensalKwhM2,kwp:e.kwp,lat:e.lat,lon:e.lon,perdaPct:e.perdaPct,cache:result.cache,note:'Estimativa climatológica de longo prazo pela localização (complemento). Não é garantia de geração nem substitui a previsão adotada na simulação.'},{headers});
 }catch{
  return Response.json({disponivel:false,fonte:PVGIS_SOURCE,note:'Estimativa PVGIS indisponível agora. A previsão adotada na simulação não foi alterada.'},{headers});
 }
}
