import logging
import sys

# ANSI Escape sequences for terminal colors
COLOR_RESET = "\033[0m"
COLOR_DEBUG = "\033[36m"        # Cyan
COLOR_INFO = "\033[32m"         # Green
COLOR_WARNING = "\033[33m"      # Yellow
COLOR_ERROR = "\033[31m"        # Red
COLOR_CRITICAL = "\033[41;37m"   # Red background, white text
COLOR_LOGGER = "\033[35m"       # Magenta
COLOR_TIME = "\033[90m"         # Grey


class UnifiedColoredFormatter(logging.Formatter):
    """Custom logging Formatter that adds ANSI color highlighting to log output."""

    def format(self, record: logging.LogRecord) -> str:
        # Save original values to restore them afterwards
        orig_levelname = record.levelname
        orig_name = record.name

        # Determine level color
        level_color = COLOR_INFO
        if record.levelno == logging.DEBUG:
            level_color = COLOR_DEBUG
        elif record.levelno == logging.WARNING:
            level_color = COLOR_WARNING
        elif record.levelno == logging.ERROR:
            level_color = COLOR_ERROR
        elif record.levelno == logging.CRITICAL:
            level_color = COLOR_CRITICAL

        # Format levelname with fixed width for beautiful alignment
        record.levelname = f"{level_color}{record.levelname:<7}{COLOR_RESET}"
        
        # Format logger name with color
        record.name = f"{COLOR_LOGGER}{record.name}{COLOR_RESET}"

        # Format the record using parent class (which formats asctime)
        formatted = super().format(record)

        # Color the timestamp in the formatted string if it exists
        if hasattr(record, "asctime") and record.asctime:
            formatted = formatted.replace(record.asctime, f"{COLOR_TIME}{record.asctime}{COLOR_RESET}", 1)

        # Restore original values
        record.levelname = orig_levelname
        record.name = orig_name

        return formatted


def setup_logging():
    """Sets up the centralized logger for the UAV backend application and unifies Uvicorn logs."""
    # Create the unified console handler and colored formatter
    handler = logging.StreamHandler(sys.stdout)
    formatter = UnifiedColoredFormatter(
        fmt="%(asctime)s - %(levelname)s - [%(name)s] - %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S"
    )
    handler.setFormatter(formatter)

    # Set up our application logger
    logger = logging.getLogger("uav")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    
    # Avoid duplicate handlers if setup_logging is called multiple times (e.g. during reload)
    if logger.handlers:
        logger.handlers.clear()
    logger.addHandler(handler)

    # Configure Uvicorn loggers to use the exact same formatter, handler, and disable propagation
    for logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uvicorn_logger = logging.getLogger(logger_name)
        uvicorn_logger.setLevel(logging.INFO)
        uvicorn_logger.propagate = False
        if uvicorn_logger.handlers:
            uvicorn_logger.handlers.clear()
        uvicorn_logger.addHandler(handler)

    logger.info("Logging style unified and highlighting initialized.")

