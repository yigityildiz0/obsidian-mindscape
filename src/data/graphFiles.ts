/** Galaxy View 中作为普通文件节点参与建图的扩展名。 */
const GRAPH_EXTENSIONS = new Set(['md', 'canvas']);

export interface FileWithExtension {
	extension: string;
}

/**
 * 从 Vault.getFiles() 的结果中挑出可建图文件。
 * 扩展名按不区分大小写比较，兼容保留原始大小写的 vault 文件名。
 */
export function selectGraphFiles<T extends FileWithExtension>(files: readonly T[]): T[] {
	return files.filter((file) => GRAPH_EXTENSIONS.has(file.extension.toLowerCase()));
}

/** 标签读取只对 Markdown 文件有意义。 */
export function isMarkdownFile(file: FileWithExtension): boolean {
	return file.extension.toLowerCase() === 'md';
}

const BIRTH_KEYS = ['created', 'date', 'created_at', 'date created', 'creation date'];

/** The note's own date when it has a readable one (and it is not in the future), else the file's. */
export function noteBirth(frontmatter: Record<string, unknown> | undefined, ctime: number): number {
	const file = Number.isFinite(ctime) && ctime > 0 ? ctime : 0;
	if (!frontmatter) return file;
	for (const key of BIRTH_KEYS) {
		const raw = frontmatter[key];
		if (typeof raw !== 'string' && typeof raw !== 'number') continue;
		const at = typeof raw === 'number' ? (raw > 1e11 ? raw : NaN) : Date.parse(raw);
		if (Number.isFinite(at) && at > 0 && at < Date.now() + 86_400_000) return at;
	}
	return file;
}
