// Landlords moved into housing (scored from the places they rent out); old links land on that tab.
import { Redirect } from "expo-router";
export default function Landlords() { return <Redirect href={"/housing?tab=landlords" as never} />; }
