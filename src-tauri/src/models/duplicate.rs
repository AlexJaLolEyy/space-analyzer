use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateFile {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateGroup {
    pub content_hash: String,
    pub size: u64,
    pub files: Vec<DuplicateFile>,
    pub total_wasted: u64,
    /// Quick mode: matched by size and a larger sample, not the whole file.
    pub likely: bool,
}
