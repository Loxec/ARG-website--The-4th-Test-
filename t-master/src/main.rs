use std::io;
use std::thread;
use std::time::Duration;

use std::fs;
use std::path::PathBuf;
use std::process::Command;

fn main() {
    // INITIALIZATION

    println!("Initiating T-Master...");

    thread::sleep(Duration::from_secs(3));

    // CONFIG

    let mut settings = read_config();

    let mut target = String::from("none");
    let mut init_date: String;
    let mut is_the_date = false;

    if !get_settings(&settings, "target").is_empty() {
        target = get_settings(&settings, "target");
    } else {
        println!("log: no target specified");
    }

    if !get_settings(&settings, "init_date").is_empty() {
        init_date = get_settings(&settings, "init_date");
    } else {
        init_date = get_date();

        settings = update_setting(&settings, "init_date", &init_date);
        write_config(&settings);
    }

    let nuke_prepared_setting = get_settings(&settings, "nuke_prepared");
    let mut nuke_prepared = if nuke_prepared_setting.is_empty() {
        settings = update_setting(&settings, "nuke_prepared", "false");
        write_config(&settings);
        false
    } else {
        nuke_prepared_setting
            .parse::<bool>()
            .expect("ERROR: nuke_prepared must be 'true' or 'false'")
    };

    // DATE VERIFICATION

    if check_date(&init_date) {
        is_the_date = true;

        init_date = get_date();

        settings = update_setting(&settings, "init_date", &init_date);
        write_config(&settings);
    }

    // FAKE SENTENCE

    println!("Attaching to host...");

    thread::sleep(Duration::from_secs(2));

    println!("Locked in.");

    // COMMANDS

    let mut cmd = String::new();

    loop {
        cmd.clear();
        println!(">: ");

        let bytes_read = io::stdin()
            .read_line(&mut cmd)
            .expect("ERROR: Failed to take the input");

        if bytes_read == 0 || cmd.trim().eq_ignore_ascii_case("exit") {
            break;
        }

        match cmd.trim() {
            "INFO" => {
                println!("Target: {}", target);
                println!("Init date: {}", init_date);
                println!("Is the date ? {}", is_the_date);
                println!("Nuke prepared: {}", nuke_prepared);
                println!("Actual date: {}", get_date());
            }
            "ACQUIRE TARGET" => {
                if !is_the_date && !nuke_prepared {
                    settings = update_setting(&settings, "nuke_prepared", "true");
                    write_config(&settings);
                    nuke_prepared = true;
                    start_end_sequence();
                }
                if is_the_date && !nuke_prepared {
                    settings = update_setting(&settings, "nuke_prepared", "true");
                    write_config(&settings);
                    nuke_prepared = true;
                    start_end_sequence();
                    end_sequence();
                }
                if !is_the_date && nuke_prepared {
                    println!("Nuke already prepared");
                }
                if is_the_date && nuke_prepared {
                    println!("Two days has passed");

                    end_sequence();
                }
            }
            "" => {}
            _ => println!("Wrong command."),
        }
    }
}

// END SCENARIO

fn start_end_sequence() {
    println!("Acquiring target...");
    thread::sleep(Duration::from_secs(2));
    println!("Target acquired! Preparing nuke...");
}

fn end_sequence() {}

// WRITE CONFIG

fn write_config(content: &str) {
    let mut path = PathBuf::from(std::env::var("APPDATA").expect("APPDATA not found"));

    path.push("t-master");

    fs::create_dir_all(&path).expect("ERROR: Failed to create directory");

    path.push("config.txt");

    fs::write(path, content).expect("ERROR: Failed to write config");
}

// READ CONFIG

fn read_config() -> String {
    let mut path = PathBuf::from(std::env::var("APPDATA").expect("APPDATA not found"));

    path.push("t-master");
    path.push("config.txt");

    fs::read_to_string(path).unwrap_or_default()
}

// GET SETTINGS

fn get_settings(config: &str, setting: &str) -> String {
    for line in config.lines() {
        if let Some((key, value)) = line.split_once('=') {
            if key.trim() == setting {
                return value.trim().to_string();
            }
        }
    }

    String::new()
}

// UPDATE SETTING

fn update_setting(config: &str, setting: &str, value: &str) -> String {
    let mut updated = String::new();
    let mut found = false;

    for line in config.lines() {
        if let Some((key, _)) = line.split_once('=') {
            if key.trim() == setting {
                updated.push_str(&format!("{}={}\n", setting, value));
                found = true;
                continue;
            }
        }

        updated.push_str(line);
        updated.push('\n');
    }

    if !found {
        updated.push_str(&format!("{}={}\n", setting, value));
    }

    updated
}

// GET DATE

fn get_date() -> String {
    let output = Command::new("powershell")
        .args(["-NoProfile", "-Command", "Get-Date -Format 'dd-MM-yyyy'"])
        .output()
        .expect("ERROR: Failed to get date");

    String::from_utf8_lossy(&output.stdout).trim().to_string()
}

// CHECK DATE

fn check_date(init_date: &str) -> bool {
    has_two_days_passed(init_date, &get_date())
}

fn has_two_days_passed(init_date: &str, today: &str) -> bool {
    match (date_ordinal(init_date), date_ordinal(today)) {
        (Some(init), Some(today)) => today >= init + 2,
        _ => false,
    }
}

fn date_ordinal(date: &str) -> Option<i64> {
    let bytes = date.as_bytes();
    if bytes.len() != 10
        || bytes[2] != b'-'
        || bytes[5] != b'-'
        || !bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| matches!(index, 2 | 5) || byte.is_ascii_digit())
    {
        return None;
    }

    let day = date.get(0..2)?.parse::<i64>().ok()?;
    let month = date.get(3..5)?.parse::<i64>().ok()?;
    let year = date.get(6..10)?.parse::<i64>().ok()?;
    if year == 0 || !(1..=12).contains(&month) {
        return None;
    }

    let leap_year = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days_in_month = match month {
        2 if leap_year => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    if !(1..=days_in_month).contains(&day) {
        return None;
    }

    let days_before_year = 365 * (year - 1) + (year - 1) / 4 - (year - 1) / 100 + (year - 1) / 400;
    let days_before_month = match month {
        1 => 0,
        2 => 31,
        3 => 59,
        4 => 90,
        5 => 120,
        6 => 151,
        7 => 181,
        8 => 212,
        9 => 243,
        10 => 273,
        11 => 304,
        12 => 334,
        _ => unreachable!(),
    };
    Some(days_before_year + days_before_month + i64::from(month > 2 && leap_year) + day - 1)
}
