import { redirect } from "next/navigation";

// Hypotheses and experiments are now explored together in the Research Lab.
export default function Page() {
  redirect("/research/lab");
}
