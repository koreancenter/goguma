export * from './schema';

export type Language = 'en' | 'ko' | 'ja' | 'id';

export type UserRole = 'USER' | 'ADMIN';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  lastLogin?: string;
}

export interface UsageStat {
  date: string;
  apiCalls: number;
}

export interface UserStat {
  totalApiCalls: number;
  balance?: number;
  lastUsedAt?: string;
}

export interface SystemConfig {
  maintenanceMode: boolean;
  announcement: string;
}

export interface ScreenNode {
  id: string;
  label: string;
  description: string;
}

export type RaciRoleCode = 'R' | 'A' | 'C' | 'I' | '-';

export interface RaciAssignmentRow {
  id: string;
  workstream: string;
  taskSummary: string;
  assignments: Record<string, RaciRoleCode>;
}

export interface WorkstreamRaciConfig {
  roles: string[];
  rows: RaciAssignmentRow[];
}

export interface MetadataConfig {
  projectName: string;
  title: string;
  slogan: string;
  subtitle: string;
  description: string;
  projectOverview: {
    targetUrl: string;
    purpose: string;
    target: string;
    kpi: string;
    reference: string;
    benchmarkUrl: string;
    benchmarkAnalysis: string;
    benchmarkData?: BenchmarkSpecData;
    aiCriticism?: string;
    targetAudience?: string;
    objective?: string;
    aiRoadmap?: string;
    strategicIntent?: string;
    executiveSummary?: string;
    administrativeRoadmap?: string;
    sddSummary?: string;
    negativeConstraints?: string;
    aiDesignPrinciples?: string;
    adminMonitoringPlan?: string;
    aiStrategyDirection?: string;
    domainMode?: 'own' | 'goguma';
    gogumaSubdomain?: string;
    knowledgeSources?: { id: string; name: string; type: 'file' | 'link'; url?: string; description?: string }[];
    toneAndManner: string;
    screenList: string;
    features: string;
    wireframe: string;
    context: string;
    techStack: string;
    schedule: string;
    workstreamRaci?: WorkstreamRaciConfig;
  };
  footerInfo: {
    companyName: string;
    address: string;
    phone: string;
    email: string;
    representative: string;
  };
  platform: 'WEB' | 'APP';
  projectMode?: 'personal' | 'enterprise' | 'commercial';
  appProfile?: AppPlatformProfile;
}

export type ApplicationFormType =
  | 'web_responsive'
  | 'web_pwa'
  | 'mobile_hybrid'
  | 'mobile_native'
  | 'desktop_app'
  | 'multi_platform';

export type AppFormType = ApplicationFormType;

export type PwaSupportMode = 'none' | 'installable' | 'offline_first';

export type TargetDeviceType = 'desktop' | 'mobile' | 'tablet' | 'push_notifications';

export interface AppPlatformProfile {
  formType: ApplicationFormType;
  pwaSupport: PwaSupportMode;
  targetDevices: TargetDeviceType[];
  distributionChannel: 'web_url' | 'app_store' | 'both' | 'desktop_binary';
}

export type WireframeSectionRole = 'hero' | 'features' | 'metrics' | 'feed' | 'cta' | 'footer';
export type WireframeSlotKind = 'text' | 'image' | 'metrics' | 'list' | 'cta';
export type MobileWidgetKind = 'kpi' | 'action' | 'feed' | 'chart';

export interface LandingSectionSpec {
  id: string;
  title: string;
  role: WireframeSectionRole;
  columns: 1 | 2 | 3 | 4;
  slots: WireframeSlotKind[];
  subtitle?: string;
}

export interface LandingWireframeConfig {
  heroHeadline: string;
  heroSubheadline: string;
  primaryCtaLabel: string;
  heroStyle: 'split' | 'centered' | 'editorial';
  sections: LandingSectionSpec[];
}

export interface DesignConfig {
  themeColor: string;
  accentColor: string;
  bodyTextColor: string;
  linkColor: string;
  buttonColor: string;
  aesthetic?: string;
  layout: 'standard' | 'sidebar' | 'dashboard';
  sectionTitles: string[];
  sectionColumns: number[];
  sectionContentTypes: ('text' | 'image')[][];
  landingConfig?: LandingWireframeConfig;
  logoPalette?: string[];
  mobileConfig?: {
    widgetCount: number;
    columns: number;
    rows: number;
    showNotifications: boolean;
    showUserProfile: boolean;
    bottomNav: boolean;
    showMenuDrawer: boolean;
    bottomTabItems?: { label: string; icon: string }[];
    widgetNames?: string[];
    welcomeHeadline?: string;
    welcomeSubtext?: string;
    primaryActionLabel?: string;
    widgetTypes?: MobileWidgetKind[];
  };
}

export interface NavigationConfig {
  pageStructure: {
    id?: string;
    name: string;
    slug?: string;
    depth?: number;
    parentId?: string;
    nodeType?: 'page' | 'modal' | 'drawer';
    inMenu?: boolean;
    script?: string;
    route?: string;
    purpose?: string;
    image?: string;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string;
    metaDescription?: string;
    screenStructure?: ScreenNode[];
    analyzedScript?: string;
  }[];
  menus?: string[];
}

export interface DeploymentProfile {
  mode: 'DEVELOPMENT' | 'PRODUCTION';
  region: string;
  infraConfig: {
    provider: string;
    secretManagement: string;
    budgetLimit: string;
  };
  adminAudit: {
    budgetCode: string;
    legalApproval: 'DONE' | 'PENDING';
    institutionalSignOff: 'DONE' | 'PENDING';
  };
}

export type EntityRelationType = '1:N' | '1:1' | 'N:M';

export interface EntityRelation {
  id: string;
  targetEntityId: string;
  targetEntityName: string;
  type: EntityRelationType;
  foreignKey?: string;
  description?: string;
}

export interface DomainEntitySpec {
  id: string;
  name: string;
  tableName: string;
  description?: string;
  fieldsRaw: string;
  relations: EntityRelation[];
}

export interface BenchmarkSiteAnalysis {
  id: string;
  url: string;
  siteName: string;
  summary: string;
  targetAudience: string;
  coreFeatures: string[];
  uxHighlights: string[];
  weaknessesAndGaps: string[];
  differentiationPoints: string[];
  suggestedDataFields: string[];
  suggestedScreens: { name: string; route: string; purpose: string }[];
  groundingSources?: { title: string; uri: string }[];
  analyzedAt: string;
  modelLabel?: string;
}

export interface BenchmarkCompetitorSuggestion {
  id: string;
  name: string;
  url: string;
  category: string;
  whyRelevant: string;
  strengths: string[];
  gapsToExploit: string[];
  adoptableFeatures: string[];
}

export interface BenchmarkSpecData {
  primaryUrl: string;
  analyses: BenchmarkSiteAnalysis[];
  recommendations: BenchmarkCompetitorSuggestion[];
  adoptedItems: string[];
  adoptedKeys?: string[];
}

export interface SitePlan {
  metadata: MetadataConfig;
  design: DesignConfig;
  navigation: NavigationConfig;
  deploymentProfile?: DeploymentProfile;
  dataModel?: {
    entities: DomainEntitySpec[];
  };
  features?: {
    list: {
      id: string;
      name: string;
      priority: string;
      description: string;
      mappedScreens: string[];
    }[];
  };
  structure?: {
    pages: {
      id: string;
      path: string;
      description: string;
    }[];
  };
}

export function normalizePlan(p: any): SitePlan {
  if (!p) p = {};
  const rawEntities = Array.isArray(p.dataModel?.entities) ? p.dataModel.entities : null;
  return {
    ...p,
    metadata: {
      projectName: '',
      title: '',
      slogan: '',
      subtitle: '',
      description: '',
      ...p.metadata,
      projectOverview: {
        targetUrl: '',
        purpose: '',
        target: '',
        kpi: '',
        reference: '',
        benchmarkUrl: '',
        benchmarkAnalysis: '',
        toneAndManner: '',
        screenList: '',
        features: '',
        wireframe: '',
        context: '',
        techStack: '',
        schedule: '',
        aiCriticism: '',
        ...p.metadata?.projectOverview,
        ...(p.metadata?.projectOverview?.benchmarkData
          ? {
              benchmarkData: {
                primaryUrl: String(p.metadata.projectOverview.benchmarkData.primaryUrl || ''),
                analyses: Array.isArray(p.metadata.projectOverview.benchmarkData.analyses)
                  ? p.metadata.projectOverview.benchmarkData.analyses
                  : [],
                recommendations: Array.isArray(p.metadata.projectOverview.benchmarkData.recommendations)
                  ? p.metadata.projectOverview.benchmarkData.recommendations
                  : [],
                adoptedItems: Array.isArray(p.metadata.projectOverview.benchmarkData.adoptedItems)
                  ? p.metadata.projectOverview.benchmarkData.adoptedItems
                  : [],
                adoptedKeys: Array.isArray(p.metadata.projectOverview.benchmarkData.adoptedKeys)
                  ? p.metadata.projectOverview.benchmarkData.adoptedKeys
                  : [],
              },
            }
          : {}),
        ...(p.metadata?.projectOverview?.workstreamRaci
          ? {
              workstreamRaci: {
                roles: Array.isArray(p.metadata.projectOverview.workstreamRaci.roles)
                  ? p.metadata.projectOverview.workstreamRaci.roles.map(String)
                  : [],
                rows: Array.isArray(p.metadata.projectOverview.workstreamRaci.rows)
                  ? p.metadata.projectOverview.workstreamRaci.rows.map((r: any, idx: number) => ({
                      id: typeof r?.id === 'string' && r.id ? r.id : `raci_row_${idx + 1}`,
                      workstream: String(r?.workstream || `영역 ${idx + 1}`),
                      taskSummary: String(r?.taskSummary || ''),
                      assignments:
                        r?.assignments && typeof r.assignments === 'object' ? r.assignments : {},
                    }))
                  : [],
              },
            }
          : {}),
      },
      footerInfo: {
        companyName: '',
        address: '',
        phone: '',
        email: '',
        representative: '',
        ...p.metadata?.footerInfo
      },
      platform: p.metadata?.platform || 'WEB',
      projectMode: p.metadata?.projectMode || 'personal',
      appProfile: {
        formType:
          p.metadata?.appProfile?.formType ||
          (p.metadata?.platform === 'APP' ? 'mobile_hybrid' : 'web_responsive'),
        pwaSupport: p.metadata?.appProfile?.pwaSupport || 'none',
        targetDevices: Array.isArray(p.metadata?.appProfile?.targetDevices)
          ? p.metadata.appProfile.targetDevices
          : p.metadata?.platform === 'APP'
          ? ['mobile', 'tablet']
          : ['desktop', 'mobile'],
        distributionChannel:
          p.metadata?.appProfile?.distributionChannel ||
          (p.metadata?.platform === 'APP' ? 'app_store' : 'web_url'),
      },
    },
    design: {
      themeColor: '#3B82F6',
      accentColor: '#10B981',
      bodyTextColor: '#1E293B',
      linkColor: '#2563EB',
      buttonColor: '#3B82F6',
      layout: 'standard',
      logoPalette: [],
      ...p.design,
      sectionTitles: Array.isArray(p.design?.sectionTitles) ? p.design.sectionTitles.map(String) : [],
      sectionColumns: Array.isArray(p.design?.sectionColumns)
        ? p.design.sectionColumns.map((n: any) => Number(n) || 2)
        : [],
      sectionContentTypes: Array.isArray(p.design?.sectionContentTypes)
        ? p.design.sectionContentTypes.map((row: any) =>
            Array.isArray(row)
              ? row.map((v: any) => (v === 'image' ? 'image' : 'text'))
              : Array.isArray(row?.columns)
              ? row.columns.map((v: any) => (v === 'image' ? 'image' : 'text'))
              : []
          )
        : [],
      ...(p.design?.landingConfig
        ? {
            landingConfig: {
              heroHeadline: String(p.design.landingConfig.heroHeadline || ''),
              heroSubheadline: String(p.design.landingConfig.heroSubheadline || ''),
              primaryCtaLabel: String(p.design.landingConfig.primaryCtaLabel || ''),
              heroStyle:
                p.design.landingConfig.heroStyle === 'centered' || p.design.landingConfig.heroStyle === 'editorial'
                  ? p.design.landingConfig.heroStyle
                  : 'split',
              sections: Array.isArray(p.design.landingConfig.sections)
                ? p.design.landingConfig.sections
                : [],
            },
          }
        : {}),
      mobileConfig: {
        widgetCount: 6,
        columns: 2,
        rows: 3,
        showNotifications: true,
        showUserProfile: true,
        bottomNav: true,
        showMenuDrawer: true,
        widgetNames: Array.from({ length: 12 }, (_, i) => `Widget ${i + 1}`),
        ...p.design?.mobileConfig,
        ...(Array.isArray(p.design?.mobileConfig?.bottomTabItems)
          ? {
              bottomTabItems: p.design.mobileConfig.bottomTabItems.map((tab: any) => ({
                label: String(tab?.label || 'Tab'),
                icon: String(tab?.icon || 'home'),
              })),
            }
          : {}),
      },
    },
    navigation: {
      pageStructure: Array.isArray(p.navigation?.pageStructure)
        ? p.navigation.pageStructure.map((item: any, idx: number) => ({
            ...item,
            id: typeof item?.id === 'string' && item.id ? item.id : `p_${idx + 1}`,
            name: String(item?.name || `화면 ${idx + 1}`),
            slug: typeof item?.slug === 'string' ? item.slug : undefined,
            depth: typeof item?.depth === 'number' ? item.depth : undefined,
            parentId: typeof item?.parentId === 'string' && item.parentId ? item.parentId : undefined,
            nodeType:
              item?.nodeType === 'modal' || item?.nodeType === 'drawer' || item?.nodeType === 'page'
                ? item.nodeType
                : undefined,
            inMenu: typeof item?.inMenu === 'boolean' ? item.inMenu : undefined,
          }))
        : [],
      menus: Array.isArray(p.navigation?.menus) ? p.navigation.menus.map(String) : [],
    },
    ...(rawEntities
      ? {
          dataModel: {
            entities: rawEntities.map((ent: any, idx: number) => ({
              id: typeof ent?.id === 'string' && ent.id ? ent.id : `entity_${idx + 1}`,
              name: typeof ent?.name === 'string' && ent.name ? ent.name : `Entity${idx + 1}`,
              tableName: typeof ent?.tableName === 'string' && ent.tableName ? ent.tableName : `entity_${idx + 1}s`,
              description: typeof ent?.description === 'string' ? ent.description : '',
              fieldsRaw: typeof ent?.fieldsRaw === 'string' ? ent.fieldsRaw : '',
              relations: Array.isArray(ent?.relations)
                ? ent.relations.map((rel: any, rIdx: number) => ({
                    id: typeof rel?.id === 'string' && rel.id ? rel.id : `rel_${idx}_${rIdx}`,
                    targetEntityId: String(rel?.targetEntityId || ''),
                    targetEntityName: String(rel?.targetEntityName || ''),
                    type: rel?.type === '1:1' || rel?.type === 'N:M' ? rel.type : '1:N',
                    foreignKey: typeof rel?.foreignKey === 'string' ? rel.foreignKey : undefined,
                    description: typeof rel?.description === 'string' ? rel.description : undefined,
                  }))
                : [],
            })),
          },
        }
      : {}),
    deploymentProfile: {
      mode: 'DEVELOPMENT',
      region: '',
      ...p.deploymentProfile,
      infraConfig: {
        provider: '',
        secretManagement: '',
        budgetLimit: '',
        ...p.deploymentProfile?.infraConfig
      },
      adminAudit: {
        budgetCode: '',
        legalApproval: 'PENDING',
        institutionalSignOff: 'PENDING',
        ...p.deploymentProfile?.adminAudit
      }
    }
  };
}
