const groups = [
  { label: "待核对资料", statuses: ["WAITING_INPUT"] },
  { label: "待确认角色卡", statuses: ["WAITING_IDENTITY"] },
  { label: "待确认策划与分镜", statuses: ["WAITING_STRATEGY", "WAITING_DESIGN"] },
  { label: "待确认提示词", statuses: ["WAITING_PROMPTS"] },
  { label: "待确认样图", statuses: ["WAITING_SAMPLE_APPROVAL"] },
];

export function batchTodoGroups<Item extends { projectId: string; status: string; ready?: boolean }>(items: Item[]) {
  return groups.map(group => ({
    label: group.label,
    items: items.filter(item => item.ready !== false && group.statuses.includes(item.status)),
  })).filter(group => group.items.length);
}
