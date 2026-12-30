export type CraftCollection = {
  id: string;
  user: string;
  name: string;
  description: string;
  start_day: string;
  end_day: string;
  auto_project_tag?: string;
  auto_page_tag?: string;
  restore_key: string;
};

export type CollectionMember = { kind: 'project' | 'page'; id: string };
