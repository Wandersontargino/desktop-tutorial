import {Buffer} from 'node:buffer';
import {getSessionUser} from '@/lib/owner-session';
import {hasAdminAccess} from '@/lib/owner-session';
import {developmentSourceResponse} from '@/lib/development-source';

export const dynamic='force-dynamic';

export async function GET(request:Request) {
  return developmentSourceResponse(request,{
    getUser:()=>getSessionUser(request),
    hasAdminAccess:(req:Request)=>hasAdminAccess(req),
    readArchive:async()=>{
      const {workspaceSourceBase64} = await import('@/lib/generated/claude-workspace');
      return new Uint8Array(Buffer.from(workspaceSourceBase64,'base64'));
    },
  });
}
