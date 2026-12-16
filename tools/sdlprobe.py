import ctypes, os
sdl = ctypes.CDLL("/usr/lib/x86_64-linux-gnu/libSDL2-2.0.so.0")
class GUID(ctypes.Structure): _fields_ = [("data", ctypes.c_uint8 * 16)]
sdl.SDL_Init(0x200 | 0x2000)  # JOYSTICK | GAMECONTROLLER
sdl.SDL_JoystickGetDeviceGUID.restype = GUID
sdl.SDL_JoystickNameForIndex.restype = ctypes.c_char_p
n = sdl.SDL_NumJoysticks()
print("joysticks:", n)
for i in range(n):
    g = sdl.SDL_JoystickGetDeviceGUID(i)
    buf = ctypes.create_string_buffer(64)
    sdl.SDL_JoystickGetGUIDString(g, buf, 64)
    print(i, sdl.SDL_JoystickNameForIndex(i).decode(), buf.value.decode(), "gamecontroller" if sdl.SDL_IsGameController(i) else "")
