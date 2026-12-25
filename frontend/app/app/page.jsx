"use client";
import AccessGate from "../access";
import Workspace from "../workspace";
import "../entry.css";

export default function AppPage() {
  return <AccessGate app>{({mode,start})=><Workspace mode={mode} openAccess={start}/>}</AccessGate>;
}
