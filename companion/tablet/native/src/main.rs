use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::error::Error;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum PanelId {
    Contract,
    Location,
    Ship,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Width {
    Half,
    Full,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Panel {
    id: PanelId,
    visible: bool,
    width: Width,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Layout {
    version: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    panels: Vec<Panel>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    design: Option<Design>,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Design {
    color: String,
    image: Option<String>,
    items: Vec<Item>,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Item {
    id: String,
    target: Option<PanelId>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    instrument: Option<Instrument>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    action: Option<Action>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    opacity: Option<u8>,
    label: String,
    color: String,
    text: String,
    image: Option<String>,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Action {
    Toggle,
    Focus,
}

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Instrument {
    Speed,
    Hydrogen,
    Quantum,
    Shields,
    Gear,
    MasterMode,
    ActorHealth,
    Oxygen,
    Hunger,
    Hydration,
    HeartRate,
    BodyTemperature,
    ExternalTemperature,
    Breathable,
    Heading,
    Altitude,
    VerticalSpeed,
    Boost,
    Hull,
    QuantumState,
}

fn identifier(value: &str) -> bool {
    !value.is_empty() && value.len() <= 80 &&
        value.bytes().all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == b'-')
}

fn color(value: &str) -> bool {
    value.len() == 7 && value.starts_with('#') && value.bytes().skip(1).all(|ch| ch.is_ascii_hexdigit())
}

fn valid_design(design: &Design) -> bool {
    let ids: HashSet<_> = design.items.iter().map(|item| item.id.as_str()).collect();
    color(&design.color) && design.image.as_deref().is_none_or(identifier) &&
        design.items.len() <= 15 && ids.len() == design.items.len() &&
        ["contract", "location", "ship"].iter().all(|id| ids.contains(id)) &&
        design.items.iter().all(|item| {
            (if item.id.starts_with("button-") {
                item.target.is_some() && item.instrument.is_none()
            } else if item.id.starts_with("instrument-") {
                item.target.is_none() && item.action.is_none() && item.instrument.is_some()
            } else {
                matches!(item.id.as_str(), "contract" | "location" | "ship") && item.target.is_none() && item.action.is_none() && item.instrument.is_none()
            }) && identifier(&item.id) && item.label.chars().count() <= 48 &&
                item.opacity.is_none_or(|opacity| opacity <= 100) && color(&item.color) && color(&item.text) && item.image.as_deref().is_none_or(identifier) &&
                item.x >= 0.0 && item.y >= 0.0 && item.w >= 10.0 && item.h >= 8.0 &&
                item.x + item.w <= 100.0 && item.y + item.h <= 100.0
        })
}

impl Default for Layout {
    fn default() -> Self {
        Self {
            version: 1,
            name: None,
            design: None,
            panels: [
                (PanelId::Contract, Width::Half),
                (PanelId::Location, Width::Half),
                (PanelId::Ship, Width::Full),
            ]
            .into_iter()
            .map(|(id, width)| Panel { id, visible: true, width })
            .collect(),
        }
    }
}

fn parse(mut reader: impl Read) -> Result<Layout, Box<dyn Error>> {
    let mut bytes = Vec::new();
    reader.by_ref().take(16385).read_to_end(&mut bytes)?;
    if bytes.len() > 16384 {
        return Err("layout exceeds 16 KiB".into());
    }
    let layout: Layout = serde_json::from_slice(&bytes)?;
    let ids: HashSet<_> = layout.panels.iter().map(|panel| panel.id).collect();
    if layout.version != 1 || layout.panels.len() != 3 || ids.len() != 3 ||
        !layout.panels.iter().any(|panel| panel.visible)
    {
        return Err("layout must include each panel once and show at least one panel".into());
    }
    if layout.name.as_ref().is_some_and(|name| {
        name.is_empty() || name.trim() != name || name.chars().count() > 40 ||
            name.chars().any(char::is_control)
    }) {
        return Err("invalid preset name".into());
    }
    if layout.design.as_ref().is_some_and(|design| !valid_design(design)) {
        return Err("invalid tablet canvas".into());
    }
    Ok(layout)
}

fn save(path: &Path, layout: &Layout) -> Result<(), Box<dyn Error>> {
    let parent = path.parent().filter(|dir| !dir.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let temporary = parent.join(format!(".archverse-layout.{}.tmp", std::process::id()));
    let mut file = OpenOptions::new().write(true).create_new(true).mode(0o600).open(&temporary)?;
    let written = (|| -> Result<(), Box<dyn Error>> {
        serde_json::to_writer(&mut file, layout)?;
        file.write_all(b"\n")?;
        file.sync_all()?;
        fs::rename(&temporary, path)?;
        Ok(())
    })();
    if written.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    written
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let [operation, path] = args.as_slice() else {
        return Err("usage: archverse-tablet-layout <read|write> <layout file>".into());
    };
    let path = Path::new(path);
    let layout = match operation.to_str() {
        Some("read") => match File::open(path) {
            Ok(file) => parse(file)?,
            Err(error) if error.kind() == io::ErrorKind::NotFound => Layout::default(),
            Err(error) => return Err(error.into()),
        },
        Some("write") => {
            let layout = parse(io::stdin().lock())?;
            save(path, &layout)?;
            layout
        }
        _ => return Err("operation must be read or write".into()),
    };
    serde_json::to_writer(io::stdout().lock(), &layout)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_original_and_reordered_layouts() {
        let mut layout = Layout::default();
        layout.panels.swap(0, 2);
        layout.panels[1].visible = false;
        let bytes = serde_json::to_vec(&layout).unwrap();
        assert_eq!(parse(bytes.as_slice()).unwrap(), layout);
    }

    #[test]
    fn rejects_duplicate_panels_and_all_hidden() {
        let mut layout = Layout::default();
        for panel in &mut layout.panels {
            panel.visible = false;
        }
        assert!(parse(serde_json::to_vec(&layout).unwrap().as_slice()).is_err());
        layout.panels[0].visible = true;
        layout.panels[0].id = PanelId::Ship;
        assert!(parse(serde_json::to_vec(&layout).unwrap().as_slice()).is_err());
    }
}
