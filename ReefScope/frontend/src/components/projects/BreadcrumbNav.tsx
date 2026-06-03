import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import type { ProjectAncestor } from "../../types/project";

interface BreadcrumbNavProps {
  ancestors: ProjectAncestor[];
  currentName?: string;
}

export default function BreadcrumbNav({
  ancestors,
  currentName,
}: BreadcrumbNavProps) {
  // ancestors includes the current project as the last item
  const parentAncestors = currentName
    ? ancestors.slice(0, -1)
    : ancestors;

  return (
    <Breadcrumbs sx={{ mb: 2 }}>
      <Link
        component={RouterLink}
        to="/projects"
        underline="hover"
        color="inherit"
      >
        Projects
      </Link>
      {parentAncestors.map((a) => (
        <Link
          key={a.id}
          component={RouterLink}
          to={`/projects/${a.id}`}
          underline="hover"
          color="inherit"
        >
          {a.name}
        </Link>
      ))}
      {currentName && (
        <Typography color="text.primary">{currentName}</Typography>
      )}
    </Breadcrumbs>
  );
}
