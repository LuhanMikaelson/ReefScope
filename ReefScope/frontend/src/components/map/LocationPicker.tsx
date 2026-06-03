import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeoLocation } from "../../types/project";

// Fix default marker icon (leaflet CSS issue with bundlers)
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface LocationPickerProps {
  value: GeoLocation | null;
  onChange: (location: GeoLocation | null) => void;
  height?: number;
  disabled?: boolean;
}

function MapClickHandler({
  onClick,
}: {
  onClick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function MapCenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom() < 8 ? 10 : map.getZoom());
  }, [map, lat, lng]);
  return null;
}

export default function LocationPicker({
  value,
  onChange,
  height = 300,
  disabled = false,
}: LocationPickerProps) {
  const [latStr, setLatStr] = useState(
    value ? String(value.coordinates[1]) : ""
  );
  const [lngStr, setLngStr] = useState(
    value ? String(value.coordinates[0]) : ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Sync text fields when value changes externally
  useEffect(() => {
    if (value) {
      setLatStr(String(value.coordinates[1]));
      setLngStr(String(value.coordinates[0]));
    } else {
      setLatStr("");
      setLngStr("");
    }
  }, [value]);

  // Close results when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchResults([]);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const center = useMemo<[number, number]>(() => {
    if (value) return [value.coordinates[1], value.coordinates[0]];
    return [20, 0]; // Default world view
  }, [value]);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { headers: { "Accept-Language": "en" } }
      );
      const data = await res.json();
      return (data.display_name as string) ?? undefined;
    } catch {
      return undefined;
    }
  }, []);

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      if (disabled) return;
      const rounded = {
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
      };
      // Set coordinates immediately, then enrich with a place name
      onChange({ type: "Point", coordinates: [rounded.lng, rounded.lat] });
      const name = await reverseGeocode(rounded.lat, rounded.lng);
      if (name) {
        onChange({ type: "Point", coordinates: [rounded.lng, rounded.lat], name });
      }
    },
    [disabled, onChange, reverseGeocode]
  );

  const handleLatLngInput = useCallback(
    (newLat: string, newLng: string) => {
      const lat = parseFloat(newLat);
      const lng = parseFloat(newLng);
      if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        onChange({
          type: "Point",
          coordinates: [lng, lat],
        });
      }
    },
    [onChange]
  );

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5`,
        { headers: { "Accept-Language": "en" } }
      );
      const data: NominatimResult[] = await res.json();
      setSearchResults(data);
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const handleSelectResult = useCallback(
    (result: NominatimResult) => {
      const lat = Math.round(parseFloat(result.lat) * 1e6) / 1e6;
      const lng = Math.round(parseFloat(result.lon) * 1e6) / 1e6;
      onChange({ type: "Point", coordinates: [lng, lat], name: result.display_name });
      setSearchQuery("");
      setSearchResults([]);
    },
    [onChange]
  );

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Search for a place, click on the map, or enter coordinates manually
      </Typography>

      {/* Search box */}
      <Box ref={searchBoxRef} sx={{ position: "relative", mb: 1 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Search location…"
          value={searchQuery}
          disabled={disabled}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  {searching ? (
                    <CircularProgress size={18} />
                  ) : (
                    <IconButton size="small" onClick={handleSearch} disabled={disabled}>
                      <SearchIcon fontSize="small" />
                    </IconButton>
                  )}
                </InputAdornment>
              ),
            },
          }}
        />
        {searchResults.length > 0 && (
          <Paper
            elevation={4}
            sx={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              zIndex: 1300,
              maxHeight: 220,
              overflowY: "auto",
            }}
          >
            <List dense disablePadding>
              {searchResults.map((r) => (
                <ListItemButton key={r.place_id} onClick={() => handleSelectResult(r)}>
                  <ListItemText
                    primary={r.display_name}
                    slotProps={{ primary: { variant: "body2" } }}
                  />
                </ListItemButton>
              ))}
            </List>
          </Paper>
        )}
      </Box>

      <Box sx={{ height, borderRadius: 1, overflow: "hidden", mb: 1 }}>
        <MapContainer
          center={center}
          zoom={value ? 10 : 2}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {!disabled && <MapClickHandler onClick={handleMapClick} />}
          {value && (
            <>
              <Marker position={[value.coordinates[1], value.coordinates[0]]} />
              <MapCenter lat={value.coordinates[1]} lng={value.coordinates[0]} />
            </>
          )}
        </MapContainer>
      </Box>
      <Box sx={{ display: "flex", gap: 1 }}>
        <TextField
          label="Latitude"
          size="small"
          type="number"
          value={latStr}
          disabled={disabled}
          onChange={(e) => {
            setLatStr(e.target.value);
            handleLatLngInput(e.target.value, lngStr);
          }}
          slotProps={{ htmlInput: { min: -90, max: 90, step: 0.000001 } }}
          sx={{ flex: 1 }}
        />
        <TextField
          label="Longitude"
          size="small"
          type="number"
          value={lngStr}
          disabled={disabled}
          onChange={(e) => {
            setLngStr(e.target.value);
            handleLatLngInput(latStr, e.target.value);
          }}
          slotProps={{ htmlInput: { min: -180, max: 180, step: 0.000001 } }}
          sx={{ flex: 1 }}
        />
      </Box>
    </Box>
  );
}
