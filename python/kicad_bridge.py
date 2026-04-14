#!/usr/bin/env python3
"""
KiCad MCP Server - Python Bridge

This bridge provides communication between the TypeScript MCP server
and KiCad's IPC API (KiCad 9+). It runs as a subprocess and communicates
via stdin/stdout JSON messages.

Usage:
    python -m kicad_bridge [--socket SOCKET] [--token TOKEN]
"""

import sys
import json
import argparse
import logging
from typing import Any, Optional
from dataclasses import dataclass, asdict

# Configure logging to stderr (stdout is for IPC)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    stream=sys.stderr
)
logger = logging.getLogger(__name__)


@dataclass
class BridgeResponse:
    """Standard response format for bridge commands"""
    success: bool
    data: Optional[Any] = None
    error: Optional[str] = None


class KiCadBridge:
    """
    Bridge between Node.js and KiCad IPC API.

    This class handles communication with a running KiCad instance
    via the IPC API introduced in KiCad 9.
    """

    def __init__(self, socket_path: Optional[str] = None, token: Optional[str] = None):
        self.socket_path = socket_path
        self.token = token
        self.kicad = None
        self.board = None
        self.connected = False

    def connect(self) -> BridgeResponse:
        """Connect to KiCad IPC API"""
        try:
            # Import kipy (kicad-python)
            from kipy import KiCad

            # Connect to KiCad
            if self.socket_path and self.token:
                self.kicad = KiCad(
                    socket_path=self.socket_path,
                    kicad_token=self.token
                )
            else:
                # Auto-detect running KiCad instance
                self.kicad = KiCad()

            self.connected = True
            logger.info("Connected to KiCad IPC API")

            return BridgeResponse(
                success=True,
                data={"connected": True, "message": "Connected to KiCad IPC API"}
            )

        except ImportError:
            return BridgeResponse(
                success=False,
                error="kicad-python (kipy) is not installed. Run: pip install kicad-python"
            )
        except Exception as e:
            logger.error(f"Failed to connect to KiCad: {e}")
            return BridgeResponse(
                success=False,
                error=f"Failed to connect to KiCad: {str(e)}"
            )

    def disconnect(self) -> BridgeResponse:
        """Disconnect from KiCad"""
        self.kicad = None
        self.board = None
        self.connected = False
        return BridgeResponse(success=True, data={"connected": False})

    def get_board(self) -> BridgeResponse:
        """Get the current board from KiCad"""
        if not self.connected or not self.kicad:
            return BridgeResponse(success=False, error="Not connected to KiCad")

        try:
            self.board = self.kicad.get_board()
            if self.board is None:
                return BridgeResponse(
                    success=False,
                    error="No board is currently open in KiCad"
                )

            return BridgeResponse(
                success=True,
                data={"message": "Board loaded successfully"}
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def get_board_info(self) -> BridgeResponse:
        """Get board information"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            # Get board bounding box
            bbox = self.board.get_bounding_box()

            info = {
                "width": bbox.width / 1e6,  # Convert to mm
                "height": bbox.height / 1e6,
                "layer_count": len([l for l in self.board.get_layers() if l.is_copper]),
                "component_count": len(list(self.board.get_footprints())),
                "net_count": len(list(self.board.get_nets())),
                "track_count": len(list(self.board.get_tracks())),
            }

            return BridgeResponse(success=True, data=info)
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def get_components(self) -> BridgeResponse:
        """Get all components on the board"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            components = []
            for fp in self.board.get_footprints():
                pos = fp.position
                components.append({
                    "reference": fp.reference,
                    "value": fp.value,
                    "footprint": str(fp.library_link),
                    "position": {"x": pos.x / 1e6, "y": pos.y / 1e6},
                    "rotation": fp.orientation,
                    "layer": str(fp.layer),
                    "locked": fp.locked,
                })

            return BridgeResponse(success=True, data={"components": components})
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def get_nets(self) -> BridgeResponse:
        """Get all nets on the board"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            nets = []
            for net in self.board.get_nets():
                nets.append({
                    "name": net.name,
                    "code": net.code,
                })

            return BridgeResponse(success=True, data={"nets": nets})
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def place_component(
        self,
        reference: str,
        x: float,
        y: float,
        rotation: float = 0,
        layer: str = "F.Cu"
    ) -> BridgeResponse:
        """Place or move a component on the board"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            # Find the footprint
            fp = None
            for footprint in self.board.get_footprints():
                if footprint.reference == reference:
                    fp = footprint
                    break

            if fp is None:
                return BridgeResponse(
                    success=False,
                    error=f"Component {reference} not found on board"
                )

            # Update position (convert mm to nm)
            fp.position = (int(x * 1e6), int(y * 1e6))
            fp.orientation = rotation

            # Commit changes
            self.kicad.commit()

            return BridgeResponse(
                success=True,
                data={
                    "reference": reference,
                    "position": {"x": x, "y": y},
                    "rotation": rotation
                }
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def rotate_component(self, reference: str, angle: float) -> BridgeResponse:
        """Rotate a component by a given angle"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            fp = None
            for footprint in self.board.get_footprints():
                if footprint.reference == reference:
                    fp = footprint
                    break

            if fp is None:
                return BridgeResponse(
                    success=False,
                    error=f"Component {reference} not found"
                )

            fp.orientation = (fp.orientation + angle) % 360
            self.kicad.commit()

            return BridgeResponse(
                success=True,
                data={"reference": reference, "rotation": fp.orientation}
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def run_drc(self) -> BridgeResponse:
        """Run Design Rule Check"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            # Note: DRC through IPC API may be limited
            # Fallback to kicad-cli may be needed
            violations = []

            # This is a placeholder - actual DRC implementation
            # will use kicad-cli or the IPC API when available

            return BridgeResponse(
                success=True,
                data={
                    "message": "DRC functionality requires kicad-cli",
                    "violations": violations,
                    "error_count": 0,
                    "warning_count": 0
                }
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def export_dsn(self, output_path: str) -> BridgeResponse:
        """Export board to Specctra DSN format"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            # DSN export typically done via kicad-cli
            return BridgeResponse(
                success=True,
                data={
                    "message": "DSN export requires kicad-cli",
                    "output_path": output_path
                }
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def import_ses(self, ses_path: str) -> BridgeResponse:
        """Import routed Specctra session file"""
        if not self.board:
            result = self.get_board()
            if not result.success:
                return result

        try:
            # SES import typically done via kicad-cli
            return BridgeResponse(
                success=True,
                data={
                    "message": "SES import requires kicad-cli",
                    "ses_path": ses_path
                }
            )
        except Exception as e:
            return BridgeResponse(success=False, error=str(e))

    def handle_command(self, command: str, params: dict) -> dict:
        """Handle a command from the Node.js process"""
        handlers = {
            "connect": lambda: self.connect(),
            "disconnect": lambda: self.disconnect(),
            "get_board": lambda: self.get_board(),
            "get_board_info": lambda: self.get_board_info(),
            "get_components": lambda: self.get_components(),
            "get_nets": lambda: self.get_nets(),
            "place_component": lambda: self.place_component(**params),
            "rotate_component": lambda: self.rotate_component(**params),
            "run_drc": lambda: self.run_drc(),
            "export_dsn": lambda: self.export_dsn(**params),
            "import_ses": lambda: self.import_ses(**params),
        }

        handler = handlers.get(command)
        if not handler:
            return asdict(BridgeResponse(
                success=False,
                error=f"Unknown command: {command}"
            ))

        try:
            result = handler()
            return asdict(result)
        except Exception as e:
            logger.error(f"Command {command} failed: {e}")
            return asdict(BridgeResponse(success=False, error=str(e)))


def main():
    """Main entry point for the bridge"""
    parser = argparse.ArgumentParser(description="KiCad MCP Server Python Bridge")
    parser.add_argument("--socket", help="KiCad IPC API socket path")
    parser.add_argument("--token", help="KiCad IPC API token")
    args = parser.parse_args()

    bridge = KiCadBridge(socket_path=args.socket, token=args.token)

    logger.info("KiCad bridge started, waiting for commands...")

    # Read commands from stdin, write responses to stdout
    for line in sys.stdin:
        try:
            request = json.loads(line.strip())
            command = request.get("command", "")
            params = request.get("params", {})

            logger.debug(f"Received command: {command}")
            response = bridge.handle_command(command, params)

            # Write response to stdout
            print(json.dumps(response), flush=True)

        except json.JSONDecodeError as e:
            error_response = asdict(BridgeResponse(
                success=False,
                error=f"Invalid JSON: {e}"
            ))
            print(json.dumps(error_response), flush=True)
        except Exception as e:
            logger.error(f"Unexpected error: {e}")
            error_response = asdict(BridgeResponse(
                success=False,
                error=f"Unexpected error: {e}"
            ))
            print(json.dumps(error_response), flush=True)


if __name__ == "__main__":
    main()
