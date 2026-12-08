import type { FeatureCollection } from 'geojson';

export type GeometryKind = 'point' | 'line' | 'polygon';

export interface SymbolFill {
  color: string;
  opacity: number;
}

export interface SymbolStroke {
  color: string;
  width: number;
  dash?: number[];
}

export interface SymbolPattern {
  image: string;
}

export interface SymbolBadge {
  image: string;
  size: number;
}

export interface SymbolIcon {
  image: string;
  size: number;
}

export interface ClassSymbol {
  fill?: SymbolFill;
  stroke?: SymbolStroke;
  pattern?: SymbolPattern;
  badge?: SymbolBadge;
  icon?: SymbolIcon;
  labelColor?: string;
}

export interface LayerClass {
  value: string;
  label: string;
  symbol: ClassSymbol;
}

export interface DisplayFieldDef {
  field: string;
  label: string;
  unit?: string;
}

export interface FilterFieldDef {
  field: string;
  label: string;
}

export interface FilterValueOption {
  value: string;
  count: number;
}

export interface FilterFieldOptions {
  values: FilterValueOption[];
  nullCount: number;
}

export interface LayerMetadata {
  source: string;
  license: string;
  dataDate: string | null;
  updatePeriod: string | null;
  sourceFile: string;
  crsOriginal: string;
  crsNote: string | null;
  filterNote: string | null;
}

export interface LayerCapabilities {
  searchable: boolean;
  searchReason: string | null;
  identifiable: boolean;
  identifyReason: string | null;
  filterable: boolean;
  filterReason: string | null;
  summarizable: boolean;
  summarizeReason: string | null;
  downloadable: boolean;
  downloadReason: string | null;
  printable: boolean;
  printReason: string | null;
}

export interface LayerDef {
  id: string;
  title: string;
  group: string;
  geometry: GeometryKind;
  role: 'thematic' | 'area' | 'context';
  areaType: 'kecamatan' | 'desa' | null;
  minzoom: number | null;
  maxzoom: number | null;
  idField: string;
  idNote: string | null;
  classField: string | null;
  nameField: string | null;
  nameTemplate: string | null;
  label: { field: string; minzoom?: number } | null;
  displayFields: DisplayFieldDef[];
  searchFields: string[];
  filterFields: FilterFieldDef[];
  filterOptions: Record<string, FilterFieldOptions>;
  sourceField: string | null;
  classes: LayerClass[];
  classCounts: Record<string, number>;
  nullClassCount: number;
  featureCount: number;
  extent: [number, number, number, number];
  displayPath: string;
  analysisPath: string;
  displayBytes: number;
  analysisBytes: number;
  metadata: LayerMetadata;
  capabilities: LayerCapabilities;
}

export interface GroupDef {
  id: string;
  title: string;
  description: string;
}

export interface ThemeDef {
  id: string;
  group: string;
  title: string;
  question: string;
  description: string;
  layers: string[];
  extent: [number, number, number, number];
  previewPath: string;
  previewDarkPath?: string;
  previewAlt: string;
}

export interface SiteConfig {
  title: string;
  regionName: string;
  regionShort: string;
  benefit: string;
  compiler: string;
  report: string;
  coverage: string;
  addressCoverage: string;
  geocoderViewbox: [number, number, number, number];
}

export interface ValidationSummary {
  totalLayers: number;
  passedLayers: number;
  failedLayers: number;
  totalFeatures: number;
  searchEntries: number;
  areasCount: number;
}

export interface Catalog {
  schemaVersion: number;
  version: string;
  builtAt: string;
  publishedAt?: string;
  publisher: string;
  site: SiteConfig;
  heroPreviewPath?: string;
  heroPreviewDarkPath?: string;
  projectExtent: [number, number, number, number];
  baseLayers: string[];
  defaultViewLayers: string[];
  groups: GroupDef[];
  themes: ThemeDef[];
  layers: LayerDef[];
  validation: {
    passed: boolean;
    reportPath: string;
    summary: ValidationSummary;
  };
}

export interface ActiveReleasePointer {
  version: string;
  publishedAt: string;
  publisher: string;
  catalogPath: string;
  rolledBackAt?: string;
  rolledBackBy?: string;
  previousVersion?: string;
  validationSummary?: ValidationSummary;
}

export interface AreaRecord {
  id: string;
  sourceId: string;
  layerId: string;
  areaType: 'kecamatan' | 'desa';
  name: string;
  shortName: string;
  parentName: string;
  code: string;
  bbox: [number, number, number, number];
}

export interface SearchIndexItem {
  id: string;
  layerId: string;
  layerTitle: string;
  title: string;
  classLabel: string;
  parentRegion: string;
  areaId: string | null;
  bbox: [number, number, number, number];
  center: [number, number];
  tokens: string[];
}

export type SourceLoadState = 'idle' | 'loading' | 'loaded' | 'error';

export interface LayerDataStatus {
  state: SourceLoadState;
  error?: string;
  data?: FeatureCollection;
}
