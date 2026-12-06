import SolarApp from './solar-app';
import { requireOwnerUser } from './owner-auth';
export const dynamic = 'force-dynamic';
export default async function Home() {
  const user = await requireOwnerUser('/');
  return <SolarApp signedIn userName={user.fullName || 'Wanderson'} />;
}
