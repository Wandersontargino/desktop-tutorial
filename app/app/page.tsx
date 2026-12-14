import SolarApp from '../solar-app';
import { requireOwnerUser } from '../owner-auth';
export const dynamic = 'force-dynamic';
// Área privada da plataforma (antes era a home `/`). Só o dono entra;
// sem sessão, requireOwnerUser redireciona para /login?return_to=/app.
export default async function PrivateApp() {
  const user = await requireOwnerUser('/app');
  return <SolarApp signedIn userName={user.fullName || 'Wanderson'} />;
}
