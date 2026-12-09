import FamilyApp from './family-app';
import {redirect} from 'next/navigation';
import {currentMember} from '../server/auth-runtime';
import {publicMember} from '../server/email-auth';
export const dynamic='force-dynamic';
export default async function Home(){const member=await currentMember();if(!member)redirect('/login');return <FamilyApp currentMember={publicMember(member)}/>;}
