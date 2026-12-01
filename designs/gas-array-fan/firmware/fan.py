"""Gas Array B: two-wire 5 V fan ON/OFF through TCA9536 at 7-bit 0x41.

Supply this board with a suitable 3.3 V source before enabling the fan.
P0 enables the current-limited input; P1 enables the boost; P2 reads FAULTn.
Power-up is hardware OFF. Communication loss retains the last output state;
this is not a watchdog. Status confirms digital commands, not fan rotation.
"""
try:
    from utime import sleep_ms
except ImportError:
    from time import sleep
    def sleep_ms(ms):
        sleep(ms / 1000)


class Fan:
    ADDRESS = 0x41
    OFF = 0xfc
    POWER_ONLY = 0xfd
    RUN = 0xff

    def __init__(self, i2c):
        self.i2c = i2c
        self.last_fault = None
        # Set the output latch low BEFORE making P0/P1 outputs. This also
        # commands off when only the ESP32 was reset and the expander stayed on.
        self._write(0x01, self.OFF)
        self._write(0x02, 0x00)
        self._write(0x50, 0x00)  # P3 remains GPIO; keep pulls on unused inputs.
        self._write(0x03, 0xfc)  # P2/P3 inputs; P0/P1 outputs.
        self._verify_configuration()
        self.off()

    def _read(self, register):
        data = self.i2c.readfrom_mem(self.ADDRESS, register, 1)
        if len(data) != 1:
            raise OSError('Short fan-controller response')
        return data[0]

    def _write(self, register, value):
        if self.i2c.writeto(self.ADDRESS, bytes((register, value))) != 2:
            raise OSError('Incomplete fan-controller write')
        if self._read(register) != value:
            raise OSError('Fan-controller register readback mismatch')

    def _verify_configuration(self):
        if self._read(0x03) != 0xfc or self._read(0x02) != 0:
            raise OSError('Fan controller reset/reconfigured; reinitialize Fan')

    def off(self):
        """Disable both stages. Output capacitors then discharge through load/R15."""
        self._write(0x01, self.OFF)

    def on(self):
        """Clear the latch, charge input bypass, then start boost. Raises on fault."""
        try:
            self._verify_configuration()
            self.off()
            sleep_ms(10)
            self._write(0x01, self.POWER_ONLY)
            sleep_ms(10)
            self._check_fault()
            self._write(0x01, self.RUN)
            sleep_ms(20)
            self._check_fault()
            return self.status()
        except (OSError, ValueError) as error:
            self.last_fault = str(error)
            try:
                self.off()
            except (OSError, ValueError):
                pass  # Original error remains visible; loss of I2C cannot force OFF.
            raise

    def _check_fault(self):
        if not self._read(0x00) & 0x04:
            raise OSError('Fan supply fault: current limit, temperature or reverse voltage')

    def status(self):
        self._verify_configuration()
        pins = self._read(0x00)
        return {'power_enabled': bool(pins & 1), 'boost_enabled': bool(pins & 2),
                'fault': not bool(pins & 4), 'last_fault': self.last_fault}

    def poll(self):
        """Call regularly during operation; switch OFF and raise on a latched fault."""
        try:
            self._verify_configuration()
            self._check_fault()
            return self.status()
        except (OSError, ValueError) as error:
            self.last_fault = str(error)
            try:
                self.off()
            except (OSError, ValueError):
                pass
            raise
