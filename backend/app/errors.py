class ApiError(Exception):
    """An error whose message is safe and useful to show the user."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
