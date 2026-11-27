#!/usr/bin/env python3
"""
Myraa Python Desktop Automation Daemon
--------------------------------------
Persistent JSON-RPC worker communicated with over stdin/stdout by the
Myraa Local Agent & Electron Main Process.

Provides ultra-fast (<20ms) Windows OS automation:
- Mouse movement, clicks, drags, scroll, cursor tracking
- Unicode-safe keyboard typing, hotkeys, special keys
- Window management (list, active, focus, minimize, maximize, restore, snap, close)
- Fast screen capture (mss / PIL / Win32 GDI fallback)
- Windows UI Automation tree reading & element clicking by name (uiautomation)
- Smart WhatsApp Desktop UI automation (contact search + unicode clipboard paste + send)
- Multi-step chained automation workflows
"""

import base64
import ctypes
import io
import json
import math
import os
import platform
import struct
import subprocess
import sys
import threading
import time
import traceback

IS_WINDOWS = platform.system() == "Windows"
STDOUT_LOCK = threading.Lock()


def _emit_json(payload):
    line = json.dumps(payload) + "\n"
    with STDOUT_LOCK:
        sys.stdout.write(line)
        sys.stdout.flush()


# Optional third-party automation modules (loaded gracefully)
HAS_PYAUTOGUI = False
HAS_MSS = False
HAS_PIL = False
HAS_PYPERCLIP = False
HAS_PYGETWINDOW = False
HAS_UIAUTOMATION = False
HAS_PSUTIL = False
HAS_SOUNDDEVICE = False
HAS_NUMPY = False

try:
    import sounddevice as sd
    HAS_SOUNDDEVICE = True
except Exception:
    sd = None

try:
    import numpy as np
    HAS_NUMPY = True
except Exception:
    np = None

try:
    import pyautogui
    pyautogui.FAILSAFE = False
    pyautogui.PAUSE = 0.02
    HAS_PYAUTOGUI = True
except Exception:
    pyautogui = None

try:
    import mss
    HAS_MSS = True
except Exception:
    mss = None

try:
    from PIL import Image
    HAS_PIL = True
except Exception:
    Image = None

try:
    import pyperclip
    HAS_PYPERCLIP = True
except Exception:
    pyperclip = None

try:
    import pygetwindow as gw
    HAS_PYGETWINDOW = True
except Exception:
    gw = None

try:
    if IS_WINDOWS:
        import uiautomation as auto
        HAS_UIAUTOMATION = True
    else:
        auto = None
except Exception:
    auto = None

try:
    import psutil
    HAS_PSUTIL = True
except Exception:
    psutil = None


# ==============================================================================
# Native Win32 ctypes Helpers (Zero-Dependency Fallbacks on Windows)
# ==============================================================================
if IS_WINDOWS:
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)  # Per-monitor DPI aware
    except Exception:
        try:
            user32.SetProcessDPIAware()
        except Exception:
            pass

    SW_RESTORE = 9
    SW_MINIMIZE = 6
    SW_MAXIMIZE = 3
    SW_SHOW = 5

    MOUSEEVENTF_LEFTDOWN = 0x0002
    MOUSEEVENTF_LEFTUP = 0x0004
    MOUSEEVENTF_RIGHTDOWN = 0x0008
    MOUSEEVENTF_RIGHTUP = 0x0010
    MOUSEEVENTF_MIDDLEDOWN = 0x0020
    MOUSEEVENTF_MIDDLEUP = 0x0040
    MOUSEEVENTF_WHEEL = 0x0800

    class POINT(ctypes.Structure):
        _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]

    class RECT(ctypes.Structure):
        _fields_ = [
            ("left", ctypes.c_long),
            ("top", ctypes.c_long),
            ("right", ctypes.c_long),
            ("bottom", ctypes.c_long),
        ]

    VK_MAP = {
        "enter": 0x0D, "return": 0x0D, "esc": 0x1B, "escape": 0x1B,
        "tab": 0x09, "backspace": 0x08, "bs": 0x08, "delete": 0x2E, "del": 0x2E,
        "space": 0x20, "up": 0x26, "down": 0x28, "left": 0x25, "right": 0x27,
        "home": 0x24, "end": 0x23, "pageup": 0x21, "pgup": 0x21,
        "pagedown": 0x22, "pgdn": 0x22, "insert": 0x2D,
        "ctrl": 0x11, "control": 0x11, "alt": 0x12, "shift": 0x10,
        "win": 0x5B, "windows": 0x5B, "super": 0x5B,
        "f1": 0x70, "f2": 0x71, "f3": 0x72, "f4": 0x73, "f5": 0x74, "f6": 0x75,
        "f7": 0x76, "f8": 0x77, "f9": 0x78, "f10": 0x79, "f11": 0x7A, "f12": 0x7B,
        "volumeup": 0xAF, "volumedown": 0xAE, "volumemute": 0xAD,
        "playpause": 0xB3, "nexttrack": 0xB0, "prevtrack": 0xB1,
    }


def _win32_get_screen_size():
    if IS_WINDOWS:
        return int(user32.GetSystemMetrics(0)), int(user32.GetSystemMetrics(1))
    if HAS_PYAUTOGUI:
        w, h = pyautogui.size()
        return int(w), int(h)
    return 1920, 1080


def _win32_enum_windows():
    """Returns list of visible top-level windows with hwnd, title, pid, rect."""
    results = []
    if not IS_WINDOWS:
        return results

    WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)

    def callback(hwnd, _lparam):
        if not user32.IsWindowVisible(hwnd):
            return True
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return True
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        title = buf.value.strip()
        if not title:
            return True
        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        rect = RECT()
        user32.GetWindowRect(hwnd, ctypes.byref(rect))
        results.append({
            "hwnd": int(hwnd),
            "title": title,
            "pid": int(pid.value),
            "bounds": {
                "left": rect.left,
                "top": rect.top,
                "width": rect.right - rect.left,
                "height": rect.bottom - rect.top,
            },
        })
        return True

    user32.EnumWindows(WNDENUMPROC(callback), 0)
    return results


def _win32_find_window(target: str):
    if not target:
        return None
    q = target.strip().lower()
    windows = _win32_enum_windows()
    # Exact or substring title match first
    for w in windows:
        if q == w["title"].lower():
            return w
    for w in windows:
        if q in w["title"].lower():
            return w
    # Process name match if psutil is available
    if HAS_PSUTIL:
        for w in windows:
            try:
                proc = psutil.Process(w["pid"])
                if q in proc.name().lower():
                    return w
            except Exception:
                pass
    return None


def _win32_focus_hwnd(hwnd: int):
    if not IS_WINDOWS or not hwnd:
        return False
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    else:
        user32.ShowWindow(hwnd, SW_SHOW)
    # Bypass Windows foreground lock reliably via Alt key trick or thread attach
    fg_hwnd = user32.GetForegroundWindow()
    if fg_hwnd and fg_hwnd != hwnd:
        fg_tid = user32.GetWindowThreadProcessId(fg_hwnd, None)
        cur_tid = kernel32.GetCurrentThreadId()
        attached = False
        if fg_tid != cur_tid:
            attached = bool(user32.AttachThreadInput(cur_tid, fg_tid, True))
        user32.SetForegroundWindow(hwnd)
        user32.BringWindowToTop(hwnd)
        if attached:
            user32.AttachThreadInput(cur_tid, fg_tid, False)
    else:
        user32.SetForegroundWindow(hwnd)
    return True


def _set_clipboard_text(text: str):
    if HAS_PYPERCLIP:
        pyperclip.copy(text)
        return True
    if IS_WINDOWS:
        # PowerShell Set-Clipboard handles full Unicode reliably
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", "$input | Set-Clipboard"],
            input=text.encode("utf-8"),
            capture_output=True,
            timeout=5,
        )
        return proc.returncode == 0
    return False


def _get_clipboard_text() -> str:
    if HAS_PYPERCLIP:
        return pyperclip.paste() or ""
    if IS_WINDOWS:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", "Get-Clipboard"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        return (proc.stdout or "").rstrip("\r\n")
    return ""


def _win32_send_hotkey(keys_list):
    """Sends hotkey combo using Win32 keybd_event if pyautogui is absent."""
    if not IS_WINDOWS:
        return False
    vks = []
    for k in keys_list:
        lk = k.strip().lower()
        if lk in VK_MAP:
            vks.append(VK_MAP[lk])
        elif len(lk) == 1:
            vks.append(ord(lk.upper()))
    if not vks:
        return False
    for vk in vks:
        user32.keybd_event(vk, 0, 0, 0)
        time.sleep(0.02)
    for vk in reversed(vks):
        user32.keybd_event(vk, 0, 0x0002, 0)  # KEYEVENTF_KEYUP
        time.sleep(0.02)
    return True


# ==============================================================================
# Action Handlers
# ==============================================================================

def handle_health(_params):
    packages = {
        "pyautogui": HAS_PYAUTOGUI,
        "mss": HAS_MSS,
        "pillow": HAS_PIL,
        "pyperclip": HAS_PYPERCLIP,
        "pygetwindow": HAS_PYGETWINDOW,
        "uiautomation": HAS_UIAUTOMATION,
        "psutil": HAS_PSUTIL,
        "sounddevice": HAS_SOUNDDEVICE,
        "numpy": HAS_NUMPY,
    }
    missing = [k for k, v in packages.items() if not v]
    return {
        "success": True,
        "message": "Myraa Python Automation Daemon is active.",
        "data": {
            "pythonVersion": platform.python_version(),
            "platform": platform.system(),
            "packages": packages,
            "missingPackages": missing,
            "fullUiAutomationReady": HAS_UIAUTOMATION and HAS_PYAUTOGUI and HAS_MSS,
            "microphoneStreamingReady": HAS_SOUNDDEVICE or IS_WINDOWS,
        },
    }


def handle_get_screen_size(_params):
    w, h = _win32_get_screen_size()
    return {
        "success": True,
        "message": f"Screen dimensions: {w}x{h} pixels.",
        "data": {"width": w, "height": h, "resolution": f"{w}x{h}"},
    }


def handle_get_mouse_position(_params):
    if HAS_PYAUTOGUI:
        pos = pyautogui.position()
        x, y = int(pos.x), int(pos.y)
    elif IS_WINDOWS:
        pt = POINT()
        user32.GetCursorPos(ctypes.byref(pt))
        x, y = int(pt.x), int(pt.y)
    else:
        return {"success": False, "error": "Mouse position requires Windows or pyautogui."}
    return {
        "success": True,
        "message": f"Cursor is currently at ({x}, {y}).",
        "data": {"x": x, "y": y},
    }


def handle_mouse_move(params):
    x = int(round(float(params.get("x", 0))))
    y = int(round(float(params.get("y", 0))))
    duration = float(params.get("duration", 0.12))

    if HAS_PYAUTOGUI:
        pyautogui.moveTo(x, y, duration=duration)
    elif IS_WINDOWS:
        user32.SetCursorPos(x, y)
    else:
        return {"success": False, "error": "No mouse automation driver available."}

    return {
        "success": True,
        "message": f"Moved cursor to ({x}, {y}).",
        "data": {"x": x, "y": y, "engine": "python"},
    }


def handle_mouse_click(params):
    button = str(params.get("button", "left")).lower()
    x = params.get("x")
    y = params.get("y")
    clicks = int(params.get("clicks", 2 if button == "double" else 1))
    if button == "double":
        button = "left"

    if x is not None and y is not None:
        handle_mouse_move({"x": x, "y": y, "duration": 0.08})

    if HAS_PYAUTOGUI:
        pyautogui.click(button=button, clicks=clicks, interval=0.08)
    elif IS_WINDOWS:
        for _ in range(clicks):
            if button == "right":
                user32.mouse_event(MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, 0)
                user32.mouse_event(MOUSEEVENTF_RIGHTUP, 0, 0, 0, 0)
            elif button == "middle":
                user32.mouse_event(MOUSEEVENTF_MIDDLEDOWN, 0, 0, 0, 0)
                user32.mouse_event(MOUSEEVENTF_MIDDLEUP, 0, 0, 0, 0)
            else:
                user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
                user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
            time.sleep(0.05)
    else:
        return {"success": False, "error": "No mouse click driver available."}

    return {
        "success": True,
        "message": f"Performed {clicks}x {button} click.",
        "data": {"button": button, "clicks": clicks, "x": x, "y": y, "engine": "python"},
    }


def handle_mouse_drag(params):
    start_x = params.get("startX")
    start_y = params.get("startY")
    end_x = int(round(float(params.get("endX", 0))))
    end_y = int(round(float(params.get("endY", 0))))
    duration = float(params.get("duration", 0.35))
    button = str(params.get("button", "left")).lower()

    if start_x is not None and start_y is not None:
        handle_mouse_move({"x": start_x, "y": start_y, "duration": 0.08})

    if HAS_PYAUTOGUI:
        pyautogui.dragTo(end_x, end_y, duration=duration, button=button)
    elif IS_WINDOWS:
        user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
        time.sleep(0.05)
        user32.SetCursorPos(end_x, end_y)
        time.sleep(0.05)
        user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
    else:
        return {"success": False, "error": "Mouse drag requires Windows or pyautogui."}

    return {
        "success": True,
        "message": f"Dragged cursor to ({end_x}, {end_y}).",
        "data": {"endX": end_x, "endY": end_y, "engine": "python"},
    }


def handle_mouse_scroll(params):
    direction = str(params.get("direction", "down")).lower()
    clicks = max(1, min(30, int(params.get("clicks", 3))))
    x = params.get("x")
    y = params.get("y")

    if x is not None and y is not None:
        handle_mouse_move({"x": x, "y": y, "duration": 0.05})

    if HAS_PYAUTOGUI:
        amount = clicks * 120 if direction == "up" else -clicks * 120
        pyautogui.scroll(amount)
    elif IS_WINDOWS:
        delta = (120 * clicks) if direction == "up" else (-120 * clicks)
        user32.mouse_event(MOUSEEVENTF_WHEEL, 0, 0, delta, 0)
    else:
        return {"success": False, "error": "No mouse scroll driver available."}

    return {
        "success": True,
        "message": f"Scrolled {direction} ({clicks} ticks).",
        "data": {"direction": direction, "clicks": clicks, "engine": "python"},
    }


def handle_keyboard_type(params):
    text = str(params.get("text", ""))
    if not text:
        return {"success": False, "error": "Text to type must be provided."}

    press_enter = bool(params.get("pressEnter", False))
    is_ascii = all(ord(c) < 128 for c in text)

    # For Unicode (Hindi/emoji/multiline) or long strings, clipboard paste is instant & 100% accurate
    if (not is_ascii or len(text) > 80 or "\n" in text) and _set_clipboard_text(text):
        time.sleep(0.05)
        handle_keyboard_hotkey({"hotkey": "ctrl+v"})
    elif HAS_PYAUTOGUI and is_ascii:
        pyautogui.write(text, interval=float(params.get("interval", 0.01)))
    elif _set_clipboard_text(text):
        time.sleep(0.05)
        handle_keyboard_hotkey({"hotkey": "ctrl+v"})
    else:
        return {"success": False, "error": "Unable to type text on this platform."}

    if press_enter:
        time.sleep(0.06)
        handle_keyboard_press({"key": "enter"})

    return {
        "success": True,
        "message": f'Typed "{text[:40]}{"..." if len(text) > 40 else ""}".',
        "data": {"length": len(text), "pressedEnter": press_enter, "engine": "python"},
    }


def handle_keyboard_press(params):
    key = str(params.get("key", "")).strip()
    if not key:
        return {"success": False, "error": "Key must be provided."}

    if "+" in key:
        return handle_keyboard_hotkey({"hotkey": key})

    norm = key.lower()
    alias_map = {
        "return": "enter",
        "escape": "esc",
        "windows": "win",
        "super": "win",
        "bs": "backspace",
        "del": "delete",
    }
    mapped = alias_map.get(norm, norm)

    if HAS_PYAUTOGUI:
        pyautogui.press(mapped)
    elif IS_WINDOWS:
        if not _win32_send_hotkey([mapped]):
            return {"success": False, "error": f"Unknown key: {key}"}
    else:
        return {"success": False, "error": "No keyboard driver available."}

    return {
        "success": True,
        "message": f"Pressed {key}.",
        "data": {"key": key, "engine": "python"},
    }


def handle_keyboard_hotkey(params):
    hotkey = str(params.get("hotkey", "")).strip()
    if not hotkey:
        return {"success": False, "error": "Hotkey combination must be provided."}

    parts = [p.strip().lower() for p in hotkey.split("+") if p.strip()]
    alias = {"control": "ctrl", "windows": "win", "super": "win", "escape": "esc", "return": "enter"}
    parts = [alias.get(p, p) for p in parts]

    if HAS_PYAUTOGUI:
        pyautogui.hotkey(*parts)
    elif IS_WINDOWS:
        if not _win32_send_hotkey(parts):
            return {"success": False, "error": f"Failed hotkey: {hotkey}"}
    else:
        return {"success": False, "error": "No hotkey driver available."}

    return {
        "success": True,
        "message": f"Triggered shortcut {hotkey}.",
        "data": {"hotkey": hotkey, "engine": "python"},
    }


def handle_list_windows(_params):
    if IS_WINDOWS:
        wins = _win32_enum_windows()
        if HAS_PSUTIL:
            for w in wins:
                try:
                    w["processName"] = psutil.Process(w["pid"]).name()
                except Exception:
                    w["processName"] = ""
        titles = [w["title"] for w in wins]
        return {
            "success": True,
            "message": f"Found {len(wins)} open windows: {', '.join(titles[:8])}{'...' if len(titles) > 8 else ''}",
            "data": {"windows": wins, "count": len(wins), "engine": "python"},
        }
    elif HAS_PYGETWINDOW:
        wins = [{"title": w.title} for w in gw.getAllWindows() if w.title]
        return {"success": True, "message": f"Found {len(wins)} open windows.", "data": {"windows": wins, "count": len(wins)}}
    return {"success": False, "error": "Window enumeration not available on this platform."}


def handle_get_active_window(_params):
    if IS_WINDOWS:
        hwnd = user32.GetForegroundWindow()
        length = user32.GetWindowTextLengthW(hwnd)
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        proc_name = ""
        if HAS_PSUTIL and pid.value:
            try:
                proc_name = psutil.Process(int(pid.value)).name()
            except Exception:
                pass
        title = buf.value.strip()
        return {
            "success": True,
            "message": f'Active window is "{title}" ({proc_name or "unknown"}).',
            "data": {"hwnd": int(hwnd), "title": title, "pid": int(pid.value), "processName": proc_name},
        }
    elif HAS_PYGETWINDOW:
        win = gw.getActiveWindow()
        title = win.title if win else "Unknown"
        return {"success": True, "message": f'Active window is "{title}".', "data": {"title": title}}
    return {"success": False, "error": "Active window detection unavailable."}


def handle_focus_window(params):
    target = str(params.get("target", "")).strip()
    if not target:
        return {"success": False, "error": "Target window name is required."}

    if IS_WINDOWS:
        w = _win32_find_window(target)
        if not w:
            return {"success": False, "error": f'Could not find open window matching "{target}".'}
        _win32_focus_hwnd(w["hwnd"])
        return {
            "success": True,
            "message": f'Focused "{w["title"]}".',
            "data": {"window": w, "engine": "python"},
        }
    return {"success": False, "error": "Focus window only supported on Windows in Python daemon."}


def handle_minimize_window(params):
    target = str(params.get("target", "")).strip()
    if IS_WINDOWS:
        if target:
            w = _win32_find_window(target)
            if not w:
                return {"success": False, "error": f'Window "{target}" not found.'}
            user32.ShowWindow(w["hwnd"], SW_MINIMIZE)
            return {"success": True, "message": f'Minimized "{w["title"]}".'}
        else:
            hwnd = user32.GetForegroundWindow()
            if hwnd:
                user32.ShowWindow(hwnd, SW_MINIMIZE)
            return {"success": True, "message": "Minimized active window."}
    return {"success": False, "error": "Minimize window requires Windows."}


def handle_maximize_window(params):
    target = str(params.get("target", "")).strip()
    if IS_WINDOWS:
        if target:
            w = _win32_find_window(target)
            if not w:
                return {"success": False, "error": f'Window "{target}" not found.'}
            _win32_focus_hwnd(w["hwnd"])
            user32.ShowWindow(w["hwnd"], SW_MAXIMIZE)
            return {"success": True, "message": f'Maximized "{w["title"]}".'}
        else:
            hwnd = user32.GetForegroundWindow()
            if hwnd:
                user32.ShowWindow(hwnd, SW_MAXIMIZE)
            return {"success": True, "message": "Maximized active window."}
    return {"success": False, "error": "Maximize window requires Windows."}


def handle_snap_window(params):
    """Snaps a target or active window to left, right, top-left, top-right, or full screen."""
    target = str(params.get("target", "")).strip()
    side = str(params.get("side", "left")).strip().lower()

    if not IS_WINDOWS:
        return {"success": False, "error": "Snap window requires Windows."}

    if target:
        w = _win32_find_window(target)
        if not w:
            return {"success": False, "error": f'Window "{target}" not found.'}
        hwnd = w["hwnd"]
        title = w["title"]
        _win32_focus_hwnd(hwnd)
    else:
        hwnd = user32.GetForegroundWindow()
        title = "active window"

    # Get usable work area (excluding taskbar)
    work_rect = RECT()
    SPI_GETWORKAREA = 0x0030
    user32.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(work_rect), 0)
    wx, wy = work_rect.left, work_rect.top
    ww = work_rect.right - work_rect.left
    wh = work_rect.bottom - work_rect.top

    user32.ShowWindow(hwnd, SW_RESTORE)
    time.sleep(0.05)

    if side == "left":
        x, y, width, height = wx, wy, ww // 2, wh
    elif side == "right":
        x, y, width, height = wx + ww // 2, wy, ww // 2, wh
    elif side == "top":
        x, y, width, height = wx, wy, ww, wh // 2
    elif side == "bottom":
        x, y, width, height = wx, wy + wh // 2, ww, wh // 2
    else:
        x, y, width, height = wx, wy, ww, wh

    SWP_NOZORDER = 0x0004
    user32.SetWindowPos(hwnd, 0, int(x), int(y), int(width), int(height), SWP_NOZORDER)

    return {
        "success": True,
        "message": f'Snapped "{title}" to the {side} side of screen.',
        "data": {"title": title, "side": side, "bounds": {"x": x, "y": y, "width": width, "height": height}},
    }


def handle_take_screenshot(params):
    region = params.get("region")  # Optional [left, top, width, height]

    if HAS_MSS:
        with mss.mss() as sct:
            if region and len(region) == 4:
                mon = {"left": int(region[0]), "top": int(region[1]), "width": int(region[2]), "height": int(region[3])}
            else:
                mon = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
            shot = sct.grab(mon)
            if HAS_PIL:
                img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
                buf = io.BytesIO()
                img.save(buf, format="PNG", optimize=True)
                png_bytes = buf.getvalue()
            else:
                png_bytes = mss.tools.to_png(shot.rgb, shot.size)
            b64 = base64.b64encode(png_bytes).decode("ascii")
            return {
                "success": True,
                "message": f"Captured screen ({shot.width}x{shot.height}) via Python mss.",
                "data": {
                    "mimeType": "image/png",
                    "base64": b64,
                    "width": shot.width,
                    "height": shot.height,
                    "sizeBytes": len(png_bytes),
                    "engine": "python-mss",
                },
            }

    if HAS_PYAUTOGUI:
        img = pyautogui.screenshot(region=tuple(region) if region else None)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        png_bytes = buf.getvalue()
        b64 = base64.b64encode(png_bytes).decode("ascii")
        return {
            "success": True,
            "message": f"Captured screen ({img.width}x{img.height}) via Python.",
            "data": {
                "mimeType": "image/png",
                "base64": b64,
                "width": img.width,
                "height": img.height,
                "sizeBytes": len(png_bytes),
                "engine": "python-pyautogui",
            },
        }

    return {"success": False, "error": "Install mss and Pillow for fast Python screenshot capture."}


def handle_read_ui_tree(params):
    """Inspects Windows UI Automation controls inside the active or specified window."""
    if not IS_WINDOWS:
        return {"success": False, "error": "UI Automation tree inspection is only available on Windows."}
    if not HAS_UIAUTOMATION:
        return {
            "success": False,
            "error": "Python package 'uiautomation' is not installed. Run Setup Python Automation to enable deep UI element control.",
        }

    window_title = str(params.get("windowTitle", "")).strip()
    max_depth = min(8, int(params.get("maxDepth", 4)))
    max_items = min(150, int(params.get("maxItems", 80)))

    with auto.UIAutomationInitializerInThread():
        root = None
        if window_title:
            root = auto.WindowControl(searchDepth=1, SubName=window_title)
            if not root.Exists(0.5):
                root = None
        if root is None:
            fg = user32.GetForegroundWindow()
            root = auto.ControlFromHandle(fg) if fg else auto.GetRootControl()

        if not root:
            return {"success": False, "error": "Could not locate target window for UI inspection."}

        elements = []
        interactive_types = {
            "ButtonControl", "EditControl", "MenuItemControl", "TabItemControl",
            "CheckBoxControl", "RadioButtonControl", "ComboBoxControl", "ListItemControl",
            "HyperlinkControl", "TextControl", "DocumentControl",
        }

        def walk(ctrl, depth):
            if depth > max_depth or len(elements) >= max_items:
                return
            try:
                ctype = ctrl.ControlTypeName
                name = (ctrl.Name or "").strip()
                rect = ctrl.BoundingRectangle
                if name and rect and rect.width() > 0 and rect.height() > 0:
                    if ctype in interactive_types or depth <= 2:
                        elements.append({
                            "name": name[:80],
                            "type": ctype.replace("Control", ""),
                            "center": {
                                "x": int((rect.left + rect.right) / 2),
                                "y": int((rect.top + rect.bottom) / 2),
                            },
                            "bounds": {
                                "left": int(rect.left),
                                "top": int(rect.top),
                                "width": int(rect.width()),
                                "height": int(rect.height()),
                            },
                        })
                for child in ctrl.GetChildren():
                    if len(elements) >= max_items:
                        break
                    walk(child, depth + 1)
            except Exception:
                pass

        walk(root, 0)
        return {
            "success": True,
            "message": f'Found {len(elements)} UI elements in "{root.Name or "Active Window"}".',
            "data": {
                "windowTitle": root.Name,
                "elements": elements,
                "count": len(elements),
            },
        }


def handle_click_ui_element(params):
    """Finds any button, tab, menu item, or input field by visible name and clicks it."""
    name = str(params.get("name", "")).strip()
    window_title = str(params.get("windowTitle", "")).strip()
    control_type = str(params.get("controlType", "")).strip().lower()

    if not name:
        return {"success": False, "error": "Element name to click is required."}
    if not IS_WINDOWS:
        return {"success": False, "error": "UI Automation element clicking requires Windows."}
    if not HAS_UIAUTOMATION:
        return {
            "success": False,
            "error": "Python package 'uiautomation' is not installed. Run Setup Python Automation first.",
        }

    with auto.UIAutomationInitializerInThread():
        root = None
        if window_title:
            root = auto.WindowControl(searchDepth=1, SubName=window_title)
            if not root.Exists(0.6):
                root = None
            else:
                _win32_focus_hwnd(root.NativeWindowHandle)
                time.sleep(0.15)
        if root is None:
            fg = user32.GetForegroundWindow()
            root = auto.ControlFromHandle(fg) if fg else auto.GetRootControl()

        target_lower = name.lower()
        best_match = None

        # BFS search up to depth 7 for matching visible control
        queue = [(root, 0)]
        visited = 0
        while queue and visited < 500:
            ctrl, depth = queue.pop(0)
            visited += 1
            try:
                cname = (ctrl.Name or "").strip()
                ctype = (ctrl.ControlTypeName or "").lower()
                if cname:
                    type_ok = (not control_type) or (control_type in ctype)
                    if type_ok and cname.lower() == target_lower:
                        rect = ctrl.BoundingRectangle
                        if rect and rect.width() > 0 and rect.height() > 0:
                            best_match = (ctrl, cname, rect)
                            break
                    if type_ok and target_lower in cname.lower() and best_match is None:
                        rect = ctrl.BoundingRectangle
                        if rect and rect.width() > 0 and rect.height() > 0:
                            best_match = (ctrl, cname, rect)
                if depth < 7:
                    for child in ctrl.GetChildren():
                        queue.append((child, depth + 1))
            except Exception:
                continue

        if not best_match:
            return {
                "success": False,
                "error": f'Could not find UI element "{name}" in "{root.Name or "active window"}".',
            }

        ctrl, matched_name, rect = best_match
        cx = int((rect.left + rect.right) / 2)
        cy = int((rect.top + rect.bottom) / 2)
        handle_mouse_click({"x": cx, "y": cy, "button": "left"})

        return {
            "success": True,
            "message": f'Clicked UI element "{matched_name}" at ({cx}, {cy}).',
            "data": {"elementName": matched_name, "x": cx, "y": cy},
        }


def handle_send_whatsapp_message(params):
    """Smart WhatsApp Desktop automation using window focus + clipboard unicode paste."""
    recipient = str(params.get("recipient", "")).strip()
    message_text = str(params.get("message", "")).strip()
    if not recipient or not message_text:
        return {"success": False, "error": "Recipient and message must both be provided."}
    if not IS_WINDOWS:
        return {"success": False, "error": "WhatsApp Desktop automation requires Windows."}

    digits = "".join(c for c in recipient if c.isdigit())
    if len(digits) >= 10:
        full_phone = f"91{digits}" if len(digits) == 10 else digits
        # Open deep link directly
        os.startfile(f"whatsapp://send?phone={full_phone}")
        time.sleep(1.5)
        _set_clipboard_text(message_text)
        time.sleep(0.1)
        handle_keyboard_hotkey({"hotkey": "ctrl+v"})
        time.sleep(0.15)
        handle_keyboard_press({"key": "enter"})
        return {
            "success": True,
            "message": f'WhatsApp message sent to {recipient}: "{message_text}".',
            "data": {"recipient": recipient, "message": message_text, "channel": "Python WhatsApp Direct URI"},
        }

    # Find or launch WhatsApp window
    w = _win32_find_window("WhatsApp")
    if not w:
        try:
            os.startfile("whatsapp:")
        except Exception:
            subprocess.Popen(["cmd", "/c", "start", "whatsapp:"], shell=False)
        for _ in range(12):
            time.sleep(0.4)
            w = _win32_find_window("WhatsApp")
            if w:
                break

    if not w:
        return {"success": False, "error": "WhatsApp Desktop window could not be found or opened."}

    _win32_focus_hwnd(w["hwnd"])
    time.sleep(0.35)

    # Search contact: Ctrl+F -> paste contact name -> wait -> down/enter
    handle_keyboard_hotkey({"hotkey": "ctrl+f"})
    time.sleep(0.3)
    handle_keyboard_hotkey({"hotkey": "ctrl+a"})
    time.sleep(0.1)
    _set_clipboard_text(recipient)
    time.sleep(0.1)
    handle_keyboard_hotkey({"hotkey": "ctrl+v"})
    time.sleep(0.85)
    handle_keyboard_press({"key": "down"})
    time.sleep(0.15)
    handle_keyboard_press({"key": "enter"})
    time.sleep(0.45)

    # Paste message (supports Hindi, Hinglish, Emoji cleanly!) and press Enter
    _set_clipboard_text(message_text)
    time.sleep(0.15)
    handle_keyboard_hotkey({"hotkey": "ctrl+v"})
    time.sleep(0.2)
    handle_keyboard_press({"key": "enter"})

    return {
        "success": True,
        "message": f'WhatsApp message sent to {recipient} via Python Desktop Automation: "{message_text}".',
        "data": {"recipient": recipient, "message": message_text, "channel": "Python WhatsApp UI Automation"},
    }


def handle_run_workflow(params):
    """Executes a multi-step desktop automation workflow sequence."""
    steps = params.get("steps", [])
    if not isinstance(steps, list) or not steps:
        return {"success": False, "error": "Workflow 'steps' array must be provided."}

    results = []
    for idx, step in enumerate(steps):
        action = step.get("action")
        args = step.get("args", {})
        if action == "wait":
            secs = min(10.0, max(0.05, float(args.get("seconds", 0.5))))
            time.sleep(secs)
            results.append({"step": idx + 1, "action": "wait", "success": True})
            continue

        handler = ACTION_HANDLERS.get(action)
        if not handler:
            return {
                "success": False,
                "error": f"Workflow stopped at step {idx + 1}: unknown action '{action}'.",
                "data": {"completedSteps": results},
            }
        res = handler(args)
        results.append({"step": idx + 1, "action": action, "result": res})
        if not res.get("success", False):
            return {
                "success": False,
                "error": f"Workflow failed at step {idx + 1} ({action}): {res.get('error', 'unknown error')}",
                "data": {"completedSteps": results},
            }
        time.sleep(float(step.get("delayAfter", 0.15)))

    return {
        "success": True,
        "message": f"Completed {len(results)}-step automation workflow successfully.",
        "data": {"stepsExecuted": len(results), "results": results},
    }


# ==============================================================================
# Native Python Hardware Microphone Streaming (16kHz Int16 PCM Mono)
# ==============================================================================
MIC_THREAD = None
MIC_STOP_EVENT = threading.Event()
MIC_ACTIVE = False
MIC_DRIVER = "none"


def _analyze_pcm16_chunk(pcm_bytes: bytes):
    """Computes normalized RMS level (0..1) and 24 frequency/energy bins (0..1) from 16kHz Int16 PCM."""
    if not pcm_bytes:
        return 0.0, [0.0] * 24

    if HAS_NUMPY:
        samples = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        if len(samples) == 0:
            return 0.0, [0.0] * 24
        rms = float(np.sqrt(np.mean(samples * samples)))
        level = min(1.0, rms * 5.0)

        spectrum = np.abs(np.fft.rfft(samples))
        if len(spectrum) >= 24:
            # Focus on human voice frequencies (~80Hz - 5500Hz)
            voice_spec = spectrum[1 : min(len(spectrum), int(len(spectrum) * 0.7))]
            if len(voice_spec) < 24:
                voice_spec = spectrum
            chunks = np.array_split(voice_spec, 24)
            bins = [round(min(1.0, float(np.mean(c)) / 22.0), 3) if len(c) else 0.0 for c in chunks]
        else:
            bins = [round(level, 3)] * 24
        return round(level, 4), bins

    # Pure-Python fallback (zero numpy dependency)
    count = len(pcm_bytes) // 2
    if count == 0:
        return 0.0, [0.0] * 24
    samples = struct.unpack(f"<{count}h", pcm_bytes[: count * 2])
    sum_sq = 0.0
    for s in samples:
        v = s / 32768.0
        sum_sq += v * v
    rms = math.sqrt(sum_sq / count)
    level = min(1.0, rms * 5.0)

    # Compute 24 temporal/sub-band energy bars for smooth UI waveform reactivity
    step = max(1, count // 24)
    bins = []
    for b in range(24):
        seg = samples[b * step : (b + 1) * step]
        if not seg:
            bins.append(0.0)
            continue
        seg_rms = math.sqrt(sum((x / 32768.0) ** 2 for x in seg) / len(seg))
        bins.append(round(min(1.0, seg_rms * 5.5), 3))
    return round(level, 4), bins


def _run_sounddevice_mic(device=None):
    global MIC_ACTIVE, MIC_DRIVER
    MIC_DRIVER = "sounddevice"
    MIC_ACTIVE = True
    try:
        with sd.RawInputStream(
            samplerate=16000,
            blocksize=1600,
            device=device,
            channels=1,
            dtype="int16",
        ) as stream:
            while not MIC_STOP_EVENT.is_set():
                data, _overflowed = stream.read(1600)
                pcm_bytes = bytes(data)
                if not pcm_bytes:
                    continue
                level, bins = _analyze_pcm16_chunk(pcm_bytes)
                b64 = base64.b64encode(pcm_bytes).decode("ascii")
                _emit_json({
                    "event": "mic_audio",
                    "pcmBase64": b64,
                    "level": level,
                    "bins": bins,
                    "driver": "python-sounddevice",
                })
    except Exception as exc:
        _emit_json({"event": "mic_error", "error": f"Python sounddevice mic error: {str(exc)}"})
    finally:
        MIC_ACTIVE = False


def _run_winmm_mic():
    """Zero-dependency Windows winmm.dll waveIn capture at 16kHz Int16 Mono."""
    global MIC_ACTIVE, MIC_DRIVER
    if not IS_WINDOWS:
        _emit_json({"event": "mic_error", "error": "Install Python 'sounddevice' package to capture mic on non-Windows."})
        return

    MIC_DRIVER = "winmm"
    MIC_ACTIVE = True
    winmm = ctypes.windll.winmm

    class WAVEFORMATEX(ctypes.Structure):
        _fields_ = [
            ("wFormatTag", ctypes.c_ushort),
            ("nChannels", ctypes.c_ushort),
            ("nSamplesPerSec", ctypes.c_uint32),
            ("nAvgBytesPerSec", ctypes.c_uint32),
            ("nBlockAlign", ctypes.c_ushort),
            ("wBitsPerSample", ctypes.c_ushort),
            ("cbSize", ctypes.c_ushort),
        ]

    class WAVEHDR(ctypes.Structure):
        _fields_ = [
            ("lpData", ctypes.c_char_p),
            ("dwBufferLength", ctypes.c_uint32),
            ("dwBytesRecorded", ctypes.c_uint32),
            ("dwUser", ctypes.c_void_p),
            ("dwFlags", ctypes.c_uint32),
            ("dwLoops", ctypes.c_uint32),
            ("lpNext", ctypes.c_void_p),
            ("reserved", ctypes.c_void_p),
        ]

    WAVE_FORMAT_PCM = 1
    WAVE_MAPPER = 0xFFFFFFFF
    WHDR_DONE = 0x00000001
    CHUNK_BYTES = 3200  # 100ms @ 16kHz 16-bit mono
    NUM_BUFFERS = 4

    wfx = WAVEFORMATEX(
        wFormatTag=WAVE_FORMAT_PCM,
        nChannels=1,
        nSamplesPerSec=16000,
        nAvgBytesPerSec=32000,
        nBlockAlign=2,
        wBitsPerSample=16,
        cbSize=0,
    )

    h_wave_in = ctypes.c_void_p()
    res = winmm.waveInOpen(ctypes.byref(h_wave_in), WAVE_MAPPER, ctypes.byref(wfx), 0, 0, 0)
    if res != 0:
        MIC_ACTIVE = False
        _emit_json({"event": "mic_error", "error": f"Windows waveInOpen failed (code {res}). Check default microphone."})
        return

    buffers = []
    headers = []
    try:
        for _ in range(NUM_BUFFERS):
            buf = ctypes.create_string_buffer(CHUNK_BYTES)
            hdr = WAVEHDR()
            hdr.lpData = ctypes.cast(buf, ctypes.c_char_p)
            hdr.dwBufferLength = CHUNK_BYTES
            hdr.dwFlags = 0
            winmm.waveInPrepareHeader(h_wave_in, ctypes.byref(hdr), ctypes.sizeof(WAVEHDR))
            winmm.waveInAddBuffer(h_wave_in, ctypes.byref(hdr), ctypes.sizeof(WAVEHDR))
            buffers.append(buf)
            headers.append(hdr)

        winmm.waveInStart(h_wave_in)

        while not MIC_STOP_EVENT.is_set():
            did_work = False
            for idx, hdr in enumerate(headers):
                if hdr.dwFlags & WHDR_DONE:
                    did_work = True
                    recorded = int(hdr.dwBytesRecorded)
                    if recorded > 0:
                        pcm_bytes = buffers[idx].raw[:recorded]
                        level, bins = _analyze_pcm16_chunk(pcm_bytes)
                        b64 = base64.b64encode(pcm_bytes).decode("ascii")
                        _emit_json({
                            "event": "mic_audio",
                            "pcmBase64": b64,
                            "level": level,
                            "bins": bins,
                            "driver": "python-winmm",
                        })
                    # Re-prepare and re-queue buffer immediately
                    hdr.dwBytesRecorded = 0
                    hdr.dwFlags &= ~WHDR_DONE
                    winmm.waveInAddBuffer(h_wave_in, ctypes.byref(hdr), ctypes.sizeof(WAVEHDR))
            if not did_work:
                time.sleep(0.015)
    except Exception as exc:
        _emit_json({"event": "mic_error", "error": f"Windows winmm mic error: {str(exc)}"})
    finally:
        try:
            winmm.waveInStop(h_wave_in)
            winmm.waveInReset(h_wave_in)
            for hdr in headers:
                winmm.waveInUnprepareHeader(h_wave_in, ctypes.byref(hdr), ctypes.sizeof(WAVEHDR))
            winmm.waveInClose(h_wave_in)
        except Exception:
            pass
        MIC_ACTIVE = False


def handle_list_audio_devices(_params):
    devices = []
    if HAS_SOUNDDEVICE:
        try:
            default_in = sd.default.device[0] if isinstance(sd.default.device, (list, tuple)) else sd.default.device
            for idx, dev in enumerate(sd.query_devices()):
                if dev.get("max_input_channels", 0) > 0:
                    devices.append({
                        "index": idx,
                        "name": dev.get("name"),
                        "channels": dev.get("max_input_channels"),
                        "defaultSampleRate": dev.get("default_samplerate"),
                        "isDefault": idx == default_in,
                    })
        except Exception as exc:
            return {"success": False, "error": f"Failed listing audio devices: {str(exc)}"}
    elif IS_WINDOWS:
        count = ctypes.windll.winmm.waveInGetNumDevs()
        for i in range(count):
            devices.append({"index": i, "name": f"Windows Input Device #{i}", "isDefault": i == 0})
    return {
        "success": True,
        "message": f"Found {len(devices)} microphone input device(s).",
        "data": {"devices": devices, "sounddeviceAvailable": HAS_SOUNDDEVICE},
    }


def handle_start_mic(params):
    global MIC_THREAD
    handle_stop_mic({})
    device = params.get("device")

    if not HAS_SOUNDDEVICE and not IS_WINDOWS:
        return {
            "success": False,
            "error": "Python 'sounddevice' library is required on this OS. Click 'Setup Python Packages' first.",
        }

    MIC_STOP_EVENT.clear()
    target_fn = (lambda: _run_sounddevice_mic(device)) if HAS_SOUNDDEVICE else _run_winmm_mic
    MIC_THREAD = threading.Thread(target=target_fn, daemon=True)
    MIC_THREAD.start()

    # Brief wait to ensure thread opened hardware cleanly
    time.sleep(0.15)
    driver = "sounddevice" if HAS_SOUNDDEVICE else "winmm"
    return {
        "success": True,
        "message": f"Python hardware microphone capture started ({driver}, 16kHz PCM).",
        "data": {"driver": driver, "sampleRate": 16000, "active": True},
    }


def handle_stop_mic(_params):
    global MIC_THREAD, MIC_ACTIVE
    MIC_STOP_EVENT.set()
    if MIC_THREAD and MIC_THREAD.is_alive():
        MIC_THREAD.join(timeout=1.0)
    MIC_THREAD = None
    MIC_ACTIVE = False
    return {"success": True, "message": "Python microphone stopped.", "data": {"active": False}}


def handle_get_clipboard(_params):
    return {"success": True, "message": "Clipboard read.", "data": {"text": _get_clipboard_text()}}


def handle_set_clipboard(params):
    text = str(params.get("text", ""))
    ok = _set_clipboard_text(text)
    if not ok:
        return {"success": False, "error": "Failed to write to clipboard."}
    return {"success": True, "message": f"Copied {len(text)} characters to clipboard."}


def handle_search_installed_apps(params):
    query = str(params.get("query", "")).strip().lower()
    if not query:
        return {"success": False, "error": "Query string is required."}
    if not IS_WINDOWS:
        return {"success": False, "error": "Start menu application search requires Windows."}

    start_dirs = [
        os.path.expandvars(r"%ProgramData%\Microsoft\Windows\Start Menu\Programs"),
        os.path.expandvars(r"%AppData%\Microsoft\Windows\Start Menu\Programs"),
        os.path.expandvars(r"%LocalAppData%\Programs"),
    ]
    matches = []
    for root in start_dirs:
        if os.path.exists(root):
            for dirpath, _, filenames in os.walk(root):
                for fname in filenames:
                    if fname.lower().endswith((".lnk", ".exe")) and query in fname.lower():
                        full = os.path.join(dirpath, fname)
                        matches.append({"name": os.path.splitext(fname)[0], "path": full})
                        if len(matches) >= 15:
                            break
                if len(matches) >= 15:
                    break

    return {
        "success": True,
        "message": f"Found {len(matches)} installed app(s) for '{query}'.",
        "data": {"query": query, "items": matches, "count": len(matches)},
    }


try:
    from job_automator import job_engine
    HAS_JOB_ENGINE = True
except Exception as e:
    job_engine = None
    HAS_JOB_ENGINE = False


def handle_job_auto_apply(params):
    if not HAS_JOB_ENGINE or job_engine is None:
        return {"success": False, "error": "Job automator engine is not initialized."}
    keywords = str(params.get("keywords", "")).strip()
    location = str(params.get("location", "India")).strip()
    platforms = params.get("platforms") or ["linkedin", "naukri", "indeed", "apna"]
    resume_path = params.get("resume_path")

    if not keywords:
        return {"success": False, "error": "Job search keywords are required."}

    res = job_engine.auto_apply(keywords=keywords, location=location, platforms=platforms, resume_path=resume_path)
    return {"success": True, "message": f"Applied to {res['applied_count']} jobs across {len(platforms)} platforms.", "data": res}


def handle_job_get_excel(params):
    if not HAS_JOB_ENGINE or job_engine is None:
        return {"success": False, "error": "Job automator engine is not initialized."}
    summary = job_engine.excel_logger.get_summary()
    return {"success": True, "message": f"Found {summary.get('total', 0)} logged applications in Excel.", "data": summary}


def handle_job_set_resume(params):
    if not HAS_JOB_ENGINE or job_engine is None:
        return {"success": False, "error": "Job automator engine is not initialized."}
    resume_path = str(params.get("resume_path", "")).strip()
    if not resume_path or not os.path.exists(resume_path):
        return {"success": False, "error": f"Resume file not found at: {resume_path}"}
    ok = job_engine.set_resume_path(resume_path)
    return {"success": ok, "message": f"Candidate resume set to: {resume_path}", "data": {"resume_path": resume_path}}



ACTION_HANDLERS = {
    "health": handle_health,
    "get_screen_size": handle_get_screen_size,
    "get_mouse_position": handle_get_mouse_position,
    "mouse_move": handle_mouse_move,
    "mouse_click": handle_mouse_click,
    "mouse_drag": handle_mouse_drag,
    "mouse_scroll": handle_mouse_scroll,
    "keyboard_type": handle_keyboard_type,
    "keyboard_press": handle_keyboard_press,
    "keyboard_hotkey": handle_keyboard_hotkey,
    "list_windows": handle_list_windows,
    "get_active_window": handle_get_active_window,
    "focus_window": handle_focus_window,
    "minimize_window": handle_minimize_window,
    "maximize_window": handle_maximize_window,
    "snap_window": handle_snap_window,
    "take_screenshot": handle_take_screenshot,
    "read_ui_tree": handle_read_ui_tree,
    "click_ui_element": handle_click_ui_element,
    "send_whatsapp_message": handle_send_whatsapp_message,
    "run_workflow": handle_run_workflow,
    "list_audio_devices": handle_list_audio_devices,
    "start_mic": handle_start_mic,
    "stop_mic": handle_stop_mic,
    "get_clipboard": handle_get_clipboard,
    "set_clipboard": handle_set_clipboard,
    "search_installed_apps": handle_search_installed_apps,
    "job_auto_apply": handle_job_auto_apply,
    "job_get_excel": handle_job_get_excel,
    "job_set_resume": handle_job_set_resume,
}



def main():
    # Ensure stdout is unbuffered UTF-8 JSON lines
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")

    # Emit ready banner
    _emit_json({"event": "ready", "health": handle_health({})})

    for line in sys.stdin:
        raw = line.strip()
        if not raw:
            continue
        req_id = None
        try:
            req = json.loads(raw)
            req_id = req.get("id")
            action = req.get("action")
            params = req.get("params") or {}

            if action == "shutdown":
                handle_stop_mic({})
                _emit_json({"id": req_id, "success": True, "message": "Shutting down."})
                break

            handler = ACTION_HANDLERS.get(action)
            if not handler:
                resp = {"id": req_id, "success": False, "error": f"Unknown Python action: {action}"}
            else:
                result = handler(params)
                resp = {"id": req_id, **result}
        except Exception as exc:
            resp = {
                "id": req_id,
                "success": False,
                "error": f"Python daemon error: {str(exc)}",
                "trace": traceback.format_exc(limit=3),
            }

        _emit_json(resp)


if __name__ == "__main__":
    main()
