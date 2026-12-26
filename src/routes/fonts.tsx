import { createFileRoute, notFound } from "@tanstack/react-router";

export const Route = createFileRoute("/fonts")({ beforeLoad: () => { throw notFound(); } });
