// The club directory is a website page; in the phone apps these addresses open the in-app list instead.
import { Redirect } from "expo-router";
export const ClubDirectory = (_: { school: string }) => <Redirect href="/campus" />;
export const ClubPage = (_: { school: string; slug: string }) => <Redirect href="/campus" />;
export const AllClubs = () => <Redirect href="/campus" />;
export const GreekPage = (_: { school: string }) => <Redirect href="/greek" />;
export const builtSchools = () => [] as { short: string; clubs: { slug: string }[] }[];
