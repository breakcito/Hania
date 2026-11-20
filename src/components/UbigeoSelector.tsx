import React, { useEffect, useState, useMemo } from "react";
import { Grid, Select, TextInput } from "@mantine/core";
import departamentosData from "../ubigeo/departamentos.json";
import provinciasData from "../ubigeo/provincias.json";
import distritosData from "../ubigeo/distritos.json";

interface UbigeoItem {
  id_ubigeo: string;
  nombre_ubigeo: string;
  codigo_ubigeo: string;
  etiqueta_ubigeo: string;
  id_padre_ubigeo: string;
}

const departamentos = departamentosData as UbigeoItem[];
const provinciasMap = provinciasData as Record<string, UbigeoItem[]>;
const distritosMap = distritosData as Record<string, UbigeoItem[]>;

export interface UbigeoDetails {
  ubigeo: string;
  department: string;
  province: string;
  district: string;
}

interface UbigeoSelectorProps {
  value: string;
  onChange: (ubigeo: string, details?: UbigeoDetails) => void;
  size?: "xs" | "sm" | "md";
  showCodeInput?: boolean;
}

export function resolveUbigeoCode(code: string): {
  deptId: string;
  provId: string;
  distId: string;
  department: string;
  province: string;
  district: string;
} | null {
  const clean = (code || "").trim();
  if (clean.length !== 6) return null;

  const deptCode = clean.slice(0, 2);
  const provCode = clean.slice(2, 4);
  const distCode = clean.slice(4, 6);

  // Caso especial Callao (07xxxx está bajo departamento Lima 3926 con prov 3285)
  if (deptCode === "07") {
    const limaDept = departamentos.find((d) => d.codigo_ubigeo === "15");
    const callaoProv = (
      provinciasMap[limaDept?.id_ubigeo || "3926"] || []
    ).find((p) => p.id_ubigeo === "3285");
    if (limaDept && callaoProv) {
      const dist = (distritosMap[callaoProv.id_ubigeo] || []).find(
        (di) => di.codigo_ubigeo.padStart(2, "0") === distCode,
      );
      if (dist) {
        return {
          deptId: limaDept.id_ubigeo,
          provId: callaoProv.id_ubigeo,
          distId: dist.id_ubigeo,
          department: "CALLAO",
          province: "CALLAO",
          district: dist.nombre_ubigeo.toUpperCase(),
        };
      }
    }
  }

  const dept = departamentos.find(
    (d) => d.codigo_ubigeo.padStart(2, "0") === deptCode,
  );
  if (!dept) return null;

  const provs = provinciasMap[dept.id_ubigeo] || [];
  const prov = provs.find(
    (p) =>
      p.id_ubigeo !== "3285" && p.codigo_ubigeo.padStart(2, "0") === provCode,
  );
  if (!prov) return null;

  const dists = distritosMap[prov.id_ubigeo] || [];
  const dist = dists.find(
    (di) => di.codigo_ubigeo.padStart(2, "0") === distCode,
  );
  if (!dist) return null;

  return {
    deptId: dept.id_ubigeo,
    provId: prov.id_ubigeo,
    distId: dist.id_ubigeo,
    department: dept.nombre_ubigeo.toUpperCase(),
    province: prov.nombre_ubigeo.toUpperCase(),
    district: dist.nombre_ubigeo.toUpperCase(),
  };
}

export function resolveUbigeoFromEntity(
  entity?: {
    ubigeo?: string | null;
    department?: string | null;
    province?: string | null;
    district?: string | null;
  } | null,
): string {
  if (!entity) return "150101";
  const raw = (entity.ubigeo || "").trim();
  if (/^\d{6}$/.test(raw) && resolveUbigeoCode(raw)) {
    return raw;
  }

  const depName = (entity.department || "").trim().toLowerCase();
  const provName = (entity.province || "").trim().toLowerCase();
  const distName = (entity.district || "").trim().toLowerCase();

  if (depName) {
    const dept = departamentos.find(
      (d) => d.nombre_ubigeo.toLowerCase() === depName,
    );
    if (dept) {
      const provs = provinciasMap[dept.id_ubigeo] || [];
      const prov =
        provs.find((p) => p.nombre_ubigeo.toLowerCase() === provName) ||
        provs[0];
      if (prov) {
        const dists = distritosMap[prov.id_ubigeo] || [];
        const dist =
          dists.find(
            (di) =>
              di.nombre_ubigeo.toLowerCase() === distName ||
              (raw.length === 2 && di.codigo_ubigeo.padStart(2, "0") === raw),
          ) || dists[0];
        if (dist) {
          const dCode =
            prov.id_ubigeo === "3285"
              ? "07"
              : dept.codigo_ubigeo.padStart(2, "0");
          const pCode =
            prov.id_ubigeo === "3285"
              ? "01"
              : prov.codigo_ubigeo.padStart(2, "0");
          const diCode = dist.codigo_ubigeo.padStart(2, "0");
          return `${dCode}${pCode}${diCode}`;
        }
      }
    }
  }

  return "150101";
}

function buildUbigeoDetails(
  deptId: string,
  provId: string,
  distId: string,
): UbigeoDetails | null {
  const dept = departamentos.find((d) => d.id_ubigeo === deptId);
  const prov = (provinciasMap[deptId] || []).find(
    (p) => p.id_ubigeo === provId,
  );
  const dist = (distritosMap[provId] || []).find(
    (di) => di.id_ubigeo === distId,
  );
  if (!dept || !prov || !dist) return null;

  const dCode =
    prov.id_ubigeo === "3285" ? "07" : dept.codigo_ubigeo.padStart(2, "0");
  const pCode =
    prov.id_ubigeo === "3285" ? "01" : prov.codigo_ubigeo.padStart(2, "0");
  const diCode = dist.codigo_ubigeo.padStart(2, "0");
  const fullCode = `${dCode}${pCode}${diCode}`;

  return {
    ubigeo: fullCode,
    department:
      prov.id_ubigeo === "3285" ? "CALLAO" : dept.nombre_ubigeo.toUpperCase(),
    province: prov.nombre_ubigeo.toUpperCase(),
    district: dist.nombre_ubigeo.toUpperCase(),
  };
}

export const UbigeoSelector: React.FC<UbigeoSelectorProps> = ({
  value,
  onChange,
  size = "xs",
  showCodeInput = true,
}) => {
  const [deptId, setDeptId] = useState<string | null>(null);
  const [provId, setProvId] = useState<string | null>(null);
  const [distId, setDistId] = useState<string | null>(null);

  useEffect(() => {
    const clean = (value || "").trim();
    if (!clean) {
      setDeptId(null);
      setProvId(null);
      setDistId(null);
      return;
    }
    if (clean.length === 6) {
      const resolved = resolveUbigeoCode(clean);
      if (resolved) {
        setDeptId(resolved.deptId);
        setProvId(resolved.provId);
        setDistId(resolved.distId);
      }
    }
  }, [value]);

  const deptOptions = useMemo(
    () =>
      departamentos.map((d) => ({
        value: d.id_ubigeo,
        label: d.nombre_ubigeo,
      })),
    [],
  );

  const provOptions = useMemo(() => {
    if (!deptId) return [];
    return (provinciasMap[deptId] || []).map((p) => ({
      value: p.id_ubigeo,
      label: p.nombre_ubigeo,
    }));
  }, [deptId]);

  const distOptions = useMemo(() => {
    if (!provId) return [];
    return (distritosMap[provId] || []).map((di) => ({
      value: di.id_ubigeo,
      label: di.nombre_ubigeo,
    }));
  }, [provId]);

  const handleDeptChange = (newDeptId: string | null) => {
    setDeptId(newDeptId);
    if (!newDeptId) {
      setProvId(null);
      setDistId(null);
      return;
    }
    const provs = provinciasMap[newDeptId] || [];
    const firstProv = provs[0];
    if (!firstProv) {
      setProvId(null);
      setDistId(null);
      return;
    }
    setProvId(firstProv.id_ubigeo);
    const dists = distritosMap[firstProv.id_ubigeo] || [];
    const firstDist = dists[0];
    if (!firstDist) {
      setDistId(null);
      return;
    }
    setDistId(firstDist.id_ubigeo);
    const details = buildUbigeoDetails(
      newDeptId,
      firstProv.id_ubigeo,
      firstDist.id_ubigeo,
    );
    if (details) {
      onChange(details.ubigeo, details);
    }
  };

  const handleProvChange = (newProvId: string | null) => {
    setProvId(newProvId);
    if (!deptId || !newProvId) {
      setDistId(null);
      return;
    }
    const dists = distritosMap[newProvId] || [];
    const firstDist = dists[0];
    if (!firstDist) {
      setDistId(null);
      return;
    }
    setDistId(firstDist.id_ubigeo);
    const details = buildUbigeoDetails(deptId, newProvId, firstDist.id_ubigeo);
    if (details) {
      onChange(details.ubigeo, details);
    }
  };

  const handleDistChange = (newDistId: string | null) => {
    setDistId(newDistId);
    if (!deptId || !provId || !newDistId) return;
    const details = buildUbigeoDetails(deptId, provId, newDistId);
    if (details) {
      onChange(details.ubigeo, details);
    }
  };

  return (
    <Grid>
      <Grid.Col span={{ base: 12, sm: showCodeInput ? 3.5 : 4 }}>
        <Select
          label="Departamento"
          placeholder="Elegir..."
          size={size}
          searchable
          data={deptOptions}
          value={deptId}
          onChange={handleDeptChange}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: showCodeInput ? 3.5 : 4 }}>
        <Select
          label="Provincia"
          placeholder="Elegir..."
          size={size}
          searchable
          disabled={!deptId}
          data={provOptions}
          value={provId}
          onChange={handleProvChange}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: showCodeInput ? 3.5 : 4 }}>
        <Select
          label="Distrito"
          placeholder="Elegir..."
          size={size}
          searchable
          disabled={!provId}
          data={distOptions}
          value={distId}
          onChange={handleDistChange}
        />
      </Grid.Col>
      {showCodeInput && (
        <Grid.Col span={{ base: 12, sm: 1.5 }}>
          <TextInput
            label="Ubigeo"
            size={size}
            value={value}
            onChange={(e) => onChange(e.currentTarget.value.toUpperCase())}
            maxLength={6}
            placeholder="150101"
          />
        </Grid.Col>
      )}
    </Grid>
  );
};
