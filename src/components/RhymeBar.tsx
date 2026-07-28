import { useMemo } from 'react'

/* 原型阶段的迷你押韵库：按句尾字 → 韵脚组 → 候选词 */
const RHYME_GROUPS: Record<string, { key: string; words: string[] }> = {
  an: {
    key: 'an / ian / uan',
    words: ['房间', '瞬间', '中间', '期间', '人间', '眉间', '蔓延', '宣言', '边缘', '失眠', '底线', '画面'],
  },
  ing: {
    key: 'ing / eng',
    words: ['安静', '神经', '必需', '曾经', '清醒', '拼命', '孤城', '冷风', '心声', '完整'],
  },
  i: {
    key: 'i / ü',
    words: ['身体', '用力', '抽屉', '回忆', '更替', '落地', '栖息', '雨季', '犹豫', '失去'],
  },
  ang: {
    key: 'ang',
    words: ['方向', '橱窗', '微光', '滚烫', '远方', '状况', '隐藏', '土壤', '心脏', '目光'],
  },
  ao: {
    key: 'ao',
    words: ['街道', '奔跑', '燃烧', '城堡', '喧嚣', '转角', '解药', '停靠', '破晓', '人潮'],
  },
  ou: {
    key: 'ou',
    words: ['路口', '退后', '保留', '出口', '泪流', '左右', '借口', '独奏', '走丢', '从头'],
  },
  en: {
    key: 'en / un',
    words: ['认真', '凌晨', '剧本', '青春', '体温', '裂痕', '安稳', '天真', '分寸', '黄昏'],
  },
  u: {
    key: 'u',
    words: ['退路', '深处', '凝固', '入骨', '俘虏', '夜幕', '独舞', '包袱', '放逐', '世俗'],
  },
}

/* 常见尾字 → 韵脚组 */
const CHAR_TO_GROUP: Record<string, string> = {
  间: 'an', 边: 'an', 眠: 'an', 线: 'an', 面: 'an', 言: 'an', 延: 'an', 缘: 'an', 远: 'an', 晚: 'an', 暗: 'an', 看: 'an', 半: 'an', 散: 'an',
  静: 'ing', 经: 'ing', 听: 'ing', 醒: 'ing', 命: 'ing', 城: 'ing', 风: 'ing', 声: 'ing', 整: 'ing', 冷: 'ing', 等: 'ing', 疼: 'ing',
  体: 'i', 力: 'i', 忆: 'i', 地: 'i', 季: 'i', 去: 'i', 虑: 'i', 雨: 'i', 曲: 'i', 句: 'i', 戏: 'i', 泣: 'i',
  向: 'ang', 光: 'ang', 方: 'ang', 烫: 'ang', 藏: 'ang', 脏: 'ang', 望: 'ang', 上: 'ang', 场: 'ang', 样: 'ang',
  道: 'ao', 跑: 'ao', 烧: 'ao', 嚣: 'ao', 角: 'ao', 药: 'ao', 晓: 'ao', 潮: 'ao', 笑: 'ao', 掉: 'ao', 要: 'ao',
  口: 'ou', 后: 'ou', 留: 'ou', 流: 'ou', 右: 'ou', 奏: 'ou', 丢: 'ou', 头: 'ou', 手: 'ou', 酒: 'ou', 走: 'ou',
  真: 'en', 晨: 'en', 春: 'en', 温: 'en', 痕: 'en', 稳: 'en', 寸: 'en', 昏: 'en', 人: 'en', 分: 'en', 问: 'en', 门: 'en',
  路: 'u', 处: 'u', 固: 'u', 骨: 'u', 幕: 'u', 舞: 'u', 袱: 'u', 俗: 'u', 苦: 'u', 出: 'u', 书: 'u', 树: 'u',
}

interface Props {
  anchorText: string // 当前行文本（取句尾字）
  onPick: (word: string) => void
  onClose: () => void
}

export default function RhymeBar({ anchorText, onPick, onClose }: Props) {
  const lastChar = anchorText.trim().slice(-1)
  const group = CHAR_TO_GROUP[lastChar]
    ? RHYME_GROUPS[CHAR_TO_GROUP[lastChar]]
    : null

  const words = useMemo(() => {
    if (group) return group.words
    // 没有匹配时给一组通用高频韵
    return RHYME_GROUPS.an.words
  }, [group])

  return (
    <div className="border-t border-neutral-200 bg-white px-4 pt-2 pb-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-neutral-400">
          {group ? (
            <>
              押韵提示 · 基于「{lastChar}」<span className="text-neutral-300">（{group.key}）</span>
            </>
          ) : (
            <>押韵提示 · 点词插入句尾</>
          )}
        </span>
        <button onClick={onClose} className="text-neutral-300 text-base leading-none px-1">
          ×
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {words.map((w) => (
          <button
            key={w}
            onClick={() => onPick(w)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-neutral-100 text-sm text-neutral-700 active:bg-[#3B5BFD] active:text-white"
          >
            {w}
          </button>
        ))}
      </div>
    </div>
  )
}
