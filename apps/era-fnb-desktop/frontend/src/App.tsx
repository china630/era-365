import { ShellScreen } from "./features/ShellScreen";
import { api } from "./api";

export function App() {
  return <ShellScreen api={api} />;
}
