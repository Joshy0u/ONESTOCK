import { MapPin } from "lucide-react";

/**
 * W-1: shown where a table's location filter would be when Workspace is set to one location.
 * The table then only shows that location, so a second location filter would only confuse.
 */
export function WorkspaceNote({ name }: { name: string }) {
  return (
    <span className="pill pill--scope" title="Change the location with the Workspace picker at the top left.">
      <MapPin size={12} /> Showing {name} · change in Workspace
    </span>
  );
}

/** W-2: Network map and Reports always cover every location; the Workspace picker does not apply there. */
export function AllLocationsNote() {
  return (
    <span className="pill pill--scope" title="Network map and Reports always show every location. The Workspace picker does not apply here.">
      <MapPin size={12} /> All locations · Workspace does not apply
    </span>
  );
}
